import { ok, parseJson, toApiError } from "@/lib/api";
import { saveAuditLog, updateProjectStatus, upsertLeadBrief } from "@/lib/services/db";
import { confirmBriefSchema } from "@/lib/validators";

export async function POST(request: Request) {
  try {
    const payload = await parseJson(request, confirmBriefSchema);
    const brief = await upsertLeadBrief(payload.projectId, payload.draft);

    await saveAuditLog({
      projectId: payload.projectId,
      actionType: "brief_confirmed",
      actorType: "user",
      payload: {
        areaM2: brief.areaM2,
        styleIntent: brief.styleIntent,
        budgetRange: brief.budgetRange
      }
    });

    await updateProjectStatus(payload.projectId, "style");

    return ok(brief);
  } catch (error) {
    return toApiError(error);
  }
}
