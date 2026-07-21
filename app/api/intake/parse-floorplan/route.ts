import { ok, parseJson, toApiError } from "@/lib/api";
import { mergeDrafts, runFloorplanIntake } from "@/lib/services/intake";
import { parseFloorplanSchema } from "@/lib/validators";
import { getLeadBrief, saveAuditLog, saveIntakeArtifact, updateProjectStatus, upsertLeadBrief } from "@/lib/services/db";

export async function POST(request: Request) {
  try {
    const payload = await parseJson(request, parseFloorplanSchema);
    const parsed = await runFloorplanIntake({
      floorplanText: payload.floorplanText,
      floorplanImageUrls: payload.floorplanImageUrls
    });

    await saveIntakeArtifact({
      projectId: payload.projectId,
      artifactType: "floorplan",
      rawText: payload.floorplanText,
      rawUrls: payload.floorplanImageUrls,
      parsedPayload: parsed as unknown as Record<string, unknown>
    });

    const existingBrief = await getLeadBrief(payload.projectId);
    const savedBrief = await upsertLeadBrief(
      payload.projectId,
      existingBrief ? mergeDrafts(existingBrief, parsed.draft) : parsed.draft
    );

    await updateProjectStatus(payload.projectId, "brief");

    await saveAuditLog({
      projectId: payload.projectId,
      actionType: "floorplan_parsed",
      actorType: "system",
      payload: {
        briefAutoSaved: true,
        savedAreaM2: savedBrief.areaM2,
        confidenceScore: parsed.confidenceScore,
        inferredArea: parsed.draft.areaM2
      }
    });

    return ok(parsed);
  } catch (error) {
    return toApiError(error);
  }
}
