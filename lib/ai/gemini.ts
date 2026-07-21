import { GoogleGenerativeAI } from "@google/generative-ai";
import { getEnv } from "@/lib/env";
import { resolveAssetUrl } from "@/lib/services/storage";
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
    ? "Lưu ý: V1 chỉ xử lý text chính, screenshot được lưu để sales tham khảo thủ công."
    : "";

  const prompt = `
Bạn là trợ lý trích xuất thông tin lead nội thất (thị trường Việt Nam). Trả về JSON hợp lệ, KHÔNG markdown.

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

Text hội thoại:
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
    notes: generated?.notes?.length ? generated.notes : ["Đã phân tích theo text đầu vào", "Sales cần xác nhận lại trước khi gửi báo giá"]
  };
}

export async function parseFloorplanToHints(input: {
  floorplanText: string;
  floorplanImageUrls?: string[];
}): Promise<ParseResponse> {
  const env = getEnv();
  const fallback = heuristicDraft(input.floorplanText);

  const prompt = `
Bạn là trợ lý đọc thông tin từ mô tả mặt bằng căn hộ. Trả về JSON đúng schema như sau:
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
Image refs (nếu có): ${(input.floorplanImageUrls ?? []).join(", ")}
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
    notes: generated?.notes?.length ? generated.notes : ["Phân tích floorplan đang ở chế độ heuristic", "Cần xác nhận lại mã căn và diện tích"]
  };
}

const MAX_REFERENCE_IMAGES = 6;
const MAX_REFERENCE_IMAGE_BYTES = 8 * 1024 * 1024;

type GeminiImagePart = {
  inlineData: {
    mimeType: string;
    data: string;
  };
};

function parseDataUrl(dataUrl: string): GeminiImagePart | null {
  const match = dataUrl.match(/^data:([^;,]+)(;base64)?,(.*)$/s);
  if (!match) {
    return null;
  }

  const mimeType = match[1];
  const isBase64 = Boolean(match[2]);
  const payload = match[3];

  return {
    inlineData: {
      mimeType,
      data: isBase64 ? payload : Buffer.from(decodeURIComponent(payload), "utf8").toString("base64")
    }
  };
}

async function loadReferenceImagePart(assetRefOrUrl: string): Promise<GeminiImagePart | null> {
  const resolvedUrl = await resolveAssetUrl(assetRefOrUrl, 24 * 3600);
  if (!resolvedUrl) {
    return null;
  }

  if (resolvedUrl.startsWith("data:")) {
    return parseDataUrl(resolvedUrl);
  }

  try {
    const response = await fetch(resolvedUrl, { cache: "no-store" });
    if (!response.ok) {
      return null;
    }

    const mimeType = response.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
    if (!mimeType.startsWith("image/")) {
      return null;
    }

    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_REFERENCE_IMAGE_BYTES) {
      return null;
    }

    return {
      inlineData: {
        mimeType,
        data: Buffer.from(bytes).toString("base64")
      }
    };
  } catch {
    return null;
  }
}

interface GeminiGenerateContentResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
        inlineData?: {
          mimeType?: string;
          data?: string;
        };
      }>;
    };
  }>;
  promptFeedback?: {
    blockReason?: string;
  };
  error?: {
    message?: string;
  };
}

function extractGeneratedImage(response: GeminiGenerateContentResponse): string | null {
  const parts = response.candidates?.[0]?.content?.parts ?? [];
  for (const part of parts) {
    const inlineData = part.inlineData;
    if (!inlineData?.data || !inlineData.mimeType?.startsWith("image/")) {
      continue;
    }

    return `data:${inlineData.mimeType};base64,${inlineData.data}`;
  }

  return null;
}

function extractGeneratedText(response: GeminiGenerateContentResponse): string {
  const parts = response.candidates?.[0]?.content?.parts ?? [];
  return parts
    .map((part) => part.text?.trim() ?? "")
    .filter(Boolean)
    .join(" ");
}

async function generateImageWithGeminiApi(input: {
  prompt: string;
  model: string;
  apiKey: string;
  referenceParts: GeminiImagePart[];
}): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(input.model)}:generateContent?key=${encodeURIComponent(input.apiKey)}`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [{ text: input.prompt }, ...input.referenceParts]
        }
      ],
      generationConfig: {
        responseModalities: ["TEXT", "IMAGE"]
      }
    })
  });

  const rawText = await response.text();
  let payload: GeminiGenerateContentResponse | null = null;
  try {
    payload = JSON.parse(rawText) as GeminiGenerateContentResponse;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const message = payload?.error?.message || rawText.slice(0, 240) || "Unknown image generation error";
    throw new Error(`Gemini image request failed (${response.status}): ${message}`);
  }

  if (!payload) {
    throw new Error("Gemini image request returned non-JSON response.");
  }

  const image = extractGeneratedImage(payload);
  if (!image) {
    const details = [payload.error?.message, extractGeneratedText(payload), payload.promptFeedback?.blockReason]
      .filter(Boolean)
      .join(" | ");
    throw new Error(`Gemini returned no image data${details ? `: ${details}` : ""}`);
  }

  return image;
}

function parseImageModelCandidates(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/,|\n/)
        .map((item) => item.trim())
        .filter(Boolean)
    )
  );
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

  return `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`;
}

export async function generateRoomConceptImages(input: {
  roomType: RoomType;
  styleProfile: StyleProfile;
  stylePrompt: string;
  floorplanDigest: string;
  floorplanImageUrls?: string[];
  lowResOnly?: boolean;
}): Promise<string[]> {
  const env = getEnv();
  const styleLabel = input.stylePrompt.slice(0, 40);

  if (env.GENERATE_IMAGE_MOCK) {
    return [buildMockRenderSvg(input.roomType, styleLabel, 1), buildMockRenderSvg(input.roomType, styleLabel, 2)];
  }

  if (!env.GOOGLE_API_KEY) {
    throw new Error("GOOGLE_API_KEY is missing. Set GOOGLE_API_KEY to generate real renders.");
  }
  const modelCandidates = parseImageModelCandidates(env.MODEL_IMAGE_GENERATION);
  if (modelCandidates.length === 0) {
    throw new Error("MODEL_IMAGE_GENERATION is empty. Set at least one Gemini image model.");
  }

  const referenceSources = Array.from(
    new Set([
      ...(input.floorplanImageUrls ?? []),
      ...(input.styleProfile.referenceImageUrls ?? [])
    ])
  ).slice(0, MAX_REFERENCE_IMAGES);

  const referenceParts = (
    await Promise.all(referenceSources.map((source) => loadReferenceImagePart(source)))
  ).filter((part): part is GeminiImagePart => Boolean(part));

  const promptBase = `
Tạo 2 phương án concept nội thất cho phòng ${input.roomType}.
Phong cách: ${input.stylePrompt}
Điều chỉnh thêm: ${input.styleProfile.freeTextEdits}
Ràng buộc cần tránh: ${input.styleProfile.negativeConstraints}
Floorplan digest: ${input.floorplanDigest}
Số ảnh tham chiếu hợp lệ: ${referenceParts.length}
Độ ưu tiên: ${input.lowResOnly ? "bản nháp nhanh" : "chi tiết hơn"}
Yêu cầu:
- Ảnh phải là không gian nội thất thực tế, không chứa text overlay/watermark.
- Nếu có ảnh tham chiếu, bám sát bố cục căn hộ và tông vật liệu trong ảnh tham chiếu.
`;

  const outputs: string[] = [];
  for (const variant of [1, 2]) {
    const prompt = `${promptBase}\nVariant ${variant}: khác nhau rõ ở phối màu, ánh sáng hoặc góc camera.`;
    let generatedImage: string | null = null;
    const errors: string[] = [];

    for (const model of modelCandidates) {
      try {
        generatedImage = await generateImageWithGeminiApi({
          prompt,
          model,
          apiKey: env.GOOGLE_API_KEY,
          referenceParts
        });
        break;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown error";
        errors.push(`${model}: ${message}`);
      }
    }

    if (!generatedImage) {
      throw new Error(`Image generation failed for variant ${variant}. ${errors.join(" || ")}`);
    }

    outputs.push(generatedImage);
  }

  if (outputs.length !== 2) {
    throw new Error("Image generation did not return 2 variants.");
  }

  return outputs;
}

export function validateRoomTypes(roomTypes: RoomType[]): RoomType[] {
  const allowed = new Set<string>(ROOM_TYPES);
  return roomTypes.filter((room) => allowed.has(room));
}
