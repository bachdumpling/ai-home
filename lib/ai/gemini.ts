import { GoogleGenerativeAI } from "@google/generative-ai";
import { getEnv } from "@/lib/env";
import {
  DEFAULT_LEAD_BRIEF,
  ROOM_TYPES,
  type LeadBriefDraft,
  type MissingFieldQuestion,
  type ParseResponse,
  type RoomType,
  type StyleProfile
} from "@/lib/types";
import { clamp } from "@/lib/utils";

function getClient() {
  const env = getEnv();
  if (!env.GOOGLE_API_KEY) {
    return null;
  }

  return new GoogleGenerativeAI(env.GOOGLE_API_KEY);
}

function parseArea(text: string): number | null {
  const m = text.match(/(\d{1,3}(?:[\.,]\d{1,2})?)\s?(m2|m\^2|m²)/i);
  if (!m) {
    return null;
  }

  return Number(m[1].replace(",", "."));
}

function extractByRegex(text: string, regex: RegExp): string {
  const m = text.match(regex);
  return m?.[1]?.trim() ?? "";
}

function heuristicDraft(source: string): LeadBriefDraft {
  const area = parseArea(source);
  const phone = extractByRegex(source, /(0\d{9,10})/);
  const towerCode = extractByRegex(source, /(?:toa|tòa|tower)\s*([a-z0-9\-]+)/i).toUpperCase();
  const unitCode = extractByRegex(source, /(?:can|căn|unit|truc|trục)\s*([a-z0-9\-]+)/i).toUpperCase();
  const budgetRange = extractByRegex(source, /(\d+[\s\-–]?\d*\s?(?:tr|triệu|m|ty|tỷ))/i);

  return {
    ...DEFAULT_LEAD_BRIEF,
    phone,
    towerCode,
    unitCode,
    areaM2: area,
    budgetRange,
    styleIntent: source.toLowerCase().includes("japandi") ? "Japandi" : "",
    notes: source.slice(0, 4000)
  };
}

async function generateJson<T>(modelName: string, prompt: string): Promise<T | null> {
  const client = getClient();
  if (!client) {
    return null;
  }

  try {
    const model = client.getGenerativeModel({
      model: modelName,
      generationConfig: {
        responseMimeType: "application/json"
      }
    });
    const result = await model.generateContent(prompt);
    const text = result.response.text();
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

function buildMissingQuestions(draft: LeadBriefDraft): MissingFieldQuestion[] {
  const questionMap: Record<keyof LeadBriefDraft, { questionVi: string; reason: string }> = {
    clientName: {
      questionVi: "Anh/chị cho em xin tên để tiện lên proposal?",
      reason: "Thiếu thông tin định danh khách hàng"
    },
    phone: {
      questionVi: "Anh/chị cho em xin số điện thoại liên hệ chính?",
      reason: "Thiếu kênh liên hệ để follow-up"
    },
    projectAddress: {
      questionVi: "Căn hộ thuộc dự án/tòa nào, địa chỉ cụ thể thế nào ạ?",
      reason: "Thiếu địa chỉ công trình"
    },
    towerCode: {
      questionVi: "Anh/chị cho em xin mã tòa (ví dụ SF2)?",
      reason: "Thiếu mã tòa để đối chiếu layout"
    },
    unitCode: {
      questionVi: "Anh/chị cho em xin mã căn/trục căn?",
      reason: "Thiếu mã căn để bóc tách đúng mặt bằng"
    },
    areaM2: {
      questionVi: "Diện tích tim tường/thông thủy căn hộ là bao nhiêu m2 ạ?",
      reason: "Thiếu dữ liệu diện tích để báo giá nhanh"
    },
    handoverStatus: {
      questionVi: "Nhà đã nhận bàn giao chưa hay chưa nhận ạ?",
      reason: "Thiếu trạng thái bàn giao"
    },
    styleIntent: {
      questionVi: "Anh/chị đang nghiêng về phong cách nào (modern, japandi, luxury...)?",
      reason: "Thiếu định hướng phong cách"
    },
    budgetRange: {
      questionVi: "Mức ngân sách dự kiến cho nội thất là khoảng bao nhiêu ạ?",
      reason: "Thiếu ngân sách mục tiêu"
    },
    moveInDate: {
      questionVi: "Anh/chị dự kiến thời điểm vào ở khi nào để em canh tiến độ?",
      reason: "Thiếu mốc thời gian kỳ vọng"
    },
    notes: {
      questionVi: "Anh/chị có yêu cầu đặc biệt nào (công năng, vật liệu, đồ điện tử)?",
      reason: "Thiếu ràng buộc đặc biệt"
    }
  };

  return (Object.keys(questionMap) as Array<keyof LeadBriefDraft>)
    .filter((key) => {
      const value = draft[key];
      if (typeof value === "string") {
        return value.trim().length === 0;
      }

      return value === null;
    })
    .slice(0, 6)
    .map((field, idx) => ({
      field,
      questionVi: questionMap[field].questionVi,
      reason: questionMap[field].reason,
      confidence: clamp(0.9 - idx * 0.08, 0.5, 0.95)
    }));
}

export async function parseChatToBrief(input: {
  chatText: string;
  screenshotUrls?: string[];
}): Promise<ParseResponse> {
  const env = getEnv();
  const fallback = heuristicDraft(input.chatText);
  const screenshotHint = input.screenshotUrls?.length
    ? "Luu y: V1 chi xu ly text chinh, screenshot duoc luu de sales tham khao thu cong."
    : "";

  const prompt = `
Ban la tro ly trich xuat thong tin lead noi that (thi truong Viet Nam). Tra ve JSON hop le, KHONG markdown.

Schema:
{
  "draft": {
    "clientName": "",
    "phone": "",
    "projectAddress": "",
    "towerCode": "",
    "unitCode": "",
    "areaM2": null,
    "handoverStatus": "unknown|not_handover|handovered",
    "styleIntent": "",
    "budgetRange": "",
    "moveInDate": "",
    "notes": ""
  },
  "confidenceScore": 0.0,
  "notes": ["..."]
}

Text hoi thoai:
${input.chatText}
${screenshotHint}
`;

  const generated = await generateJson<{ draft: LeadBriefDraft; confidenceScore: number; notes: string[] }>(
    env.MODEL_TEXT_EXTRACTION,
    prompt
  );

  const draft: LeadBriefDraft = generated?.draft
    ? {
        ...DEFAULT_LEAD_BRIEF,
        ...generated.draft,
        areaM2: generated.draft.areaM2 === null ? null : Number(generated.draft.areaM2)
      }
    : fallback;

  const missingQuestions = buildMissingQuestions(draft);
  const confidenceScore = clamp(generated?.confidenceScore ?? 0.62, 0.35, 0.98);

  return {
    draft,
    missingQuestions,
    confidenceScore,
    notes: generated?.notes?.length ? generated.notes : ["Da phan tich theo text dau vao", "Sales can xac nhan lai truoc khi gui bao gia"]
  };
}

export async function parseFloorplanToHints(input: {
  floorplanText: string;
  floorplanImageUrls?: string[];
}): Promise<ParseResponse> {
  const env = getEnv();
  const fallback = heuristicDraft(input.floorplanText);

  const prompt = `
Ban la tro ly doc thong tin tu mo ta mat bang can ho. Tra ve JSON dung schema nhu sau:
{
  "draft": {
    "clientName": "",
    "phone": "",
    "projectAddress": "",
    "towerCode": "",
    "unitCode": "",
    "areaM2": null,
    "handoverStatus": "unknown|not_handover|handovered",
    "styleIntent": "",
    "budgetRange": "",
    "moveInDate": "",
    "notes": ""
  },
  "confidenceScore": 0.0,
  "notes": ["..."]
}

Floorplan text:
${input.floorplanText}
Image refs (neu co): ${(input.floorplanImageUrls ?? []).join(", ")}
`;

  const generated = await generateJson<{ draft: LeadBriefDraft; confidenceScore: number; notes: string[] }>(
    env.MODEL_VISION_EXTRACTION,
    prompt
  );

  const draft: LeadBriefDraft = generated?.draft
    ? {
        ...DEFAULT_LEAD_BRIEF,
        ...generated.draft,
        areaM2: generated.draft.areaM2 === null ? null : Number(generated.draft.areaM2)
      }
    : fallback;

  const missingQuestions = buildMissingQuestions(draft);

  return {
    draft,
    missingQuestions,
    confidenceScore: clamp(generated?.confidenceScore ?? 0.6, 0.3, 0.98),
    notes: generated?.notes?.length ? generated.notes : ["Phan tich floorplan dang o che do heuristic", "Can xac nhan lai ma can va dien tich"]
  };
}

function buildMockRenderSvg(roomType: RoomType, styleLabel: string, variant: number): string {
  const color = variant === 1 ? "#F2EAD8" : "#E4EEF8";
  const title = `${roomType.replaceAll("_", " ")} - ${styleLabel}`;

  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='1280' height='720'>
<defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0%' stop-color='${color}'/><stop offset='100%' stop-color='#ffffff'/></linearGradient></defs>
<rect width='100%' height='100%' fill='url(#g)'/>
<rect x='80' y='100' width='1120' height='520' rx='24' fill='white' stroke='#d9d9d9'/>
<text x='120' y='200' font-size='42' font-family='Arial' fill='#1f2937'>AI Concept Render</text>
<text x='120' y='270' font-size='36' font-family='Arial' fill='#374151'>${title}</text>
<text x='120' y='330' font-size='24' font-family='Arial' fill='#6b7280'>Variant ${variant}</text>
<text x='120' y='390' font-size='24' font-family='Arial' fill='#6b7280'>Low-cost mock image fallback</text>
</svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export async function generateRoomConceptImages(input: {
  roomType: RoomType;
  styleProfile: StyleProfile;
  stylePrompt: string;
  floorplanDigest: string;
  lowResOnly?: boolean;
}): Promise<string[]> {
  const env = getEnv();
  const styleLabel = input.stylePrompt.slice(0, 40);

  if (env.GENERATE_IMAGE_MOCK) {
    return [buildMockRenderSvg(input.roomType, styleLabel, 1), buildMockRenderSvg(input.roomType, styleLabel, 2)];
  }

  const client = getClient();
  if (!client) {
    return [buildMockRenderSvg(input.roomType, styleLabel, 1), buildMockRenderSvg(input.roomType, styleLabel, 2)];
  }

  try {
    const model = client.getGenerativeModel({ model: env.MODEL_IMAGE_GENERATION });
    const prompt = `
Tao 2 phuong an concept noi that cho phong ${input.roomType}.
Phong cach: ${input.stylePrompt}
Dieu chinh them: ${input.styleProfile.freeTextEdits}
Rang buoc can tranh: ${input.styleProfile.negativeConstraints}
Floorplan digest: ${input.floorplanDigest}
Do uu tien: ${input.lowResOnly ? "ban nhap nhanh" : "chi tiet hon"}
`;

    const result = await model.generateContent(prompt);
    const response = result.response;
    const parts = response.candidates?.[0]?.content?.parts ?? [];
    const imageParts = parts
      .map((part) => {
        const inlineData = (part as { inlineData?: { mimeType?: string; data?: string } }).inlineData;
        if (!inlineData?.data || !inlineData.mimeType?.startsWith("image/")) {
          return null;
        }

        return `data:${inlineData.mimeType};base64,${inlineData.data}`;
      })
      .filter((item): item is string => Boolean(item));

    if (imageParts.length >= 2) {
      return imageParts.slice(0, 2);
    }

    if (imageParts.length === 1) {
      return [imageParts[0], buildMockRenderSvg(input.roomType, styleLabel, 2)];
    }
  } catch {
    // fall back to deterministic SVG output
  }

  return [buildMockRenderSvg(input.roomType, styleLabel, 1), buildMockRenderSvg(input.roomType, styleLabel, 2)];
}

export function validateRoomTypes(roomTypes: RoomType[]): RoomType[] {
  const allowed = new Set<string>(ROOM_TYPES);
  return roomTypes.filter((room) => allowed.has(room));
}
