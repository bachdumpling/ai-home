import { ok, parseJson, toApiError } from "@/lib/api";
import { generateRoomScenarios } from "@/lib/services/scenarios";
import { saveAuditLog } from "@/lib/services/db";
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

    return ok(scenarios);
  } catch (error) {
    return toApiError(error);
  }
}
