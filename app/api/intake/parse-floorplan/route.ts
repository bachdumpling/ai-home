import { ok, parseJson, toApiError } from "@/lib/api";
import { runFloorplanIntake } from "@/lib/services/intake";
import { parseFloorplanSchema } from "@/lib/validators";
import { saveAuditLog, saveIntakeArtifact } from "@/lib/services/db";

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

    await saveAuditLog({
      projectId: payload.projectId,
      actionType: "floorplan_parsed",
      actorType: "system",
      payload: {
        confidenceScore: parsed.confidenceScore,
        inferredArea: parsed.draft.areaM2
      }
    });

    return ok(parsed);
  } catch (error) {
    return toApiError(error);
  }
}
