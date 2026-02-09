import { ok, parseJson, toApiError } from "@/lib/api";
import { createQuoteEstimate, getLeadBrief, listPricebookItems, saveAuditLog } from "@/lib/services/db";
import { calculateQuickEstimate } from "@/lib/services/quote";
import { generateQuoteSchema } from "@/lib/validators";

export async function POST(request: Request) {
  try {
    const payload = await parseJson(request, generateQuoteSchema);
    const [brief, pricebookItems] = await Promise.all([getLeadBrief(payload.projectId), listPricebookItems()]);

    if (!brief || !brief.areaM2) {
      throw new Error("Can xac nhan lead brief va dien tich truoc khi tao bao gia nhanh");
    }

    const estimate = calculateQuickEstimate({
      projectId: payload.projectId,
      areaM2: brief.areaM2,
      packageTier: payload.packageTier,
      roomAddOns: payload.roomAddOns,
      pricebookItems
    });

    const saved = await createQuoteEstimate(estimate);

    await saveAuditLog({
      projectId: payload.projectId,
      actionType: "quick_quote_generated",
      actorType: "system",
      payload: {
        quoteEstimateId: saved.id,
        packageTier: saved.packageTier,
        subtotal: saved.subtotal
      }
    });

    return ok(saved);
  } catch (error) {
    return toApiError(error);
  }
}
