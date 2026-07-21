import { ok, parseJson, toApiError } from "@/lib/api";
import { generateRoomScenarios } from "@/lib/services/scenarios";
import { saveAuditLog, updateProjectStatus } from "@/lib/services/db";
import { resolveAssetUrl } from "@/lib/services/storage";
import { generateScenariosSchema } from "@/lib/validators";
import { validateRoomTypes } from "@/lib/ai/gemini";
import { ROOM_TYPES } from "@/lib/types";

export async function POST(request: Request) {
  try {
    const payload = await parseJson(request, generateScenariosSchema);
    const roomTypes = validateRoomTypes(payload.roomTypes?.length ? payload.roomTypes : [...ROOM_TYPES]);

    const scenarios = await generateRoomScenarios({
      projectId: payload.projectId,
      roomTypes,
      styleProfile: payload.styleProfile
    });

    await saveAuditLog({
      projectId: payload.projectId,
      actionType: "scenarios_generated_batch",
      actorType: "system",
      payload: {
        roomTypes,
        scenarioCount: scenarios.length
      }
    });

    await updateProjectStatus(payload.projectId, "render");

    const scenariosWithResolvedUrls = await Promise.all(
      scenarios.map(async (scenario) => ({
        ...scenario,
        renderUrls: await Promise.all(scenario.renderUrls.map((url) => resolveAssetUrl(url))),
        selectedRenderUrl: scenario.selectedRenderUrl ? await resolveAssetUrl(scenario.selectedRenderUrl) : scenario.selectedRenderUrl
      }))
    );

    return ok(scenariosWithResolvedUrls);
  } catch (error) {
    return toApiError(error);
  }
}
