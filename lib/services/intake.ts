import { parseChatToBrief, parseFloorplanToHints } from "@/lib/ai/gemini";
import { type LeadBriefDraft, type MissingFieldQuestion, type ParseResponse } from "@/lib/types";

export async function runChatIntake(input: { chatText: string; screenshotUrls?: string[] }): Promise<ParseResponse> {
  return parseChatToBrief(input);
}

export async function runFloorplanIntake(input: {
  floorplanText: string;
  floorplanImageUrls?: string[];
}): Promise<ParseResponse> {
  return parseFloorplanToHints(input);
}

export function mergeDrafts(a: LeadBriefDraft, b: LeadBriefDraft): LeadBriefDraft {
  return {
    clientName: b.clientName || a.clientName,
    phone: b.phone || a.phone,
    projectAddress: b.projectAddress || a.projectAddress,
    towerCode: b.towerCode || a.towerCode,
    unitCode: b.unitCode || a.unitCode,
    areaM2: b.areaM2 ?? a.areaM2,
    handoverStatus: b.handoverStatus !== "unknown" ? b.handoverStatus : a.handoverStatus,
    styleIntent: b.styleIntent || a.styleIntent,
    budgetRange: b.budgetRange || a.budgetRange,
    moveInDate: b.moveInDate || a.moveInDate,
    notes: [a.notes, b.notes].filter(Boolean).join("\n")
  };
}

export function mergeMissingQuestions(a: MissingFieldQuestion[], b: MissingFieldQuestion[]): MissingFieldQuestion[] {
  const merged = new Map<string, MissingFieldQuestion>();

  for (const q of [...a, ...b]) {
    const current = merged.get(q.field);
    if (!current || q.confidence > current.confidence) {
      merged.set(q.field, q);
    }
  }

  return [...merged.values()].sort((x, y) => y.confidence - x.confidence);
}
