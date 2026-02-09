import { getEnv } from "@/lib/env";
import { generateRoomConceptImages } from "@/lib/ai/gemini";
import {
  countScenarioGenerations,
  createGenerationJob,
  findCachedScenario,
  getLeadBrief,
  insertRoomScenario,
  listStylePresets,
  saveAuditLog,
  updateGenerationJob,
  upsertStyleProfile
} from "@/lib/services/db";
import { uploadDataUrlAsset } from "@/lib/services/storage";
import { type RoomScenario, type RoomType, type StyleProfile } from "@/lib/types";
import { hashKey } from "@/lib/utils";

const DEFAULT_PROMPT_VERSION = "v1";
const MAX_RETRIES = 3;

function buildFloorplanDigest(source: {
  towerCode?: string;
  unitCode?: string;
  areaM2?: number | null;
  notes?: string;
}): string {
  return hashKey(`${source.towerCode ?? ""}|${source.unitCode ?? ""}|${source.areaM2 ?? ""}|${source.notes ?? ""}`);
}

async function resolveStylePrompt(styleProfile: StyleProfile): Promise<{ prompt: string; version: string }> {
  if (!styleProfile.presetId) {
    return {
      prompt: `Phong cach tong quat: ${styleProfile.freeTextEdits || "hien dai toi gian"}`,
      version: DEFAULT_PROMPT_VERSION
    };
  }

  const presets = await listStylePresets();
  const preset = presets.find((item) => item.id === styleProfile.presetId);

  if (!preset) {
    return {
      prompt: `Phong cach tu do: ${styleProfile.freeTextEdits || "hien dai"}`,
      version: DEFAULT_PROMPT_VERSION
    };
  }

  return {
    prompt: `${preset.promptTemplate}\nDieu chinh rieng: ${styleProfile.freeTextEdits}`,
    version: preset.promptVersion || DEFAULT_PROMPT_VERSION
  };
}

export async function generateRoomScenarios(input: {
  projectId: string;
  roomTypes: RoomType[];
  styleProfile: StyleProfile;
}): Promise<RoomScenario[]> {
  const env = getEnv();
  const generationCount = await countScenarioGenerations(input.projectId);
  if (generationCount >= env.MAX_GENERATIONS_PER_PROJECT) {
    throw new Error(`Vuot gioi han tao scenario tren moi project (${env.MAX_GENERATIONS_PER_PROJECT})`);
  }

  const brief = await getLeadBrief(input.projectId);
  const floorplanDigest = buildFloorplanDigest({
    towerCode: brief?.towerCode,
    unitCode: brief?.unitCode,
    areaM2: brief?.areaM2,
    notes: brief?.notes
  });

  const savedStyle = await upsertStyleProfile(input.projectId, input.styleProfile);
  const stylePromptMeta = await resolveStylePrompt(savedStyle);

  const results: RoomScenario[] = [];

  for (const roomType of input.roomTypes) {
    const cacheKey = hashKey(`${roomType}|${JSON.stringify(savedStyle)}|${floorplanDigest}`);
    const cached = await findCachedScenario(input.projectId, roomType, cacheKey);

    if (cached) {
      results.push(cached);
      continue;
    }

    const jobId = await createGenerationJob({
      projectId: input.projectId,
      jobType: "scenario_generation",
      payload: {
        roomType,
        cacheKey,
        floorplanDigest,
        styleProfile: savedStyle
      }
    });

    let attempts = 0;
    let completed = false;
    let lastError = "Unknown error";

    while (!completed && attempts < MAX_RETRIES) {
      attempts += 1;
      await updateGenerationJob(jobId, { status: "processing", attempts });

      try {
        const renderDataUrls = await generateRoomConceptImages({
          roomType,
          styleProfile: savedStyle,
          stylePrompt: stylePromptMeta.prompt,
          floorplanDigest,
          lowResOnly: true
        });

        const uploadedRefs = await Promise.all(
          renderDataUrls.map((dataUrl, idx) =>
            uploadDataUrlAsset({
              projectId: input.projectId,
              fileName: `${roomType}-option-${idx + 1}.png`,
              dataUrl
            })
          )
        );

        const scenario = await insertRoomScenario({
          projectId: input.projectId,
          roomType,
          promptVersion: stylePromptMeta.version,
          renderUrls: uploadedRefs,
          selectedRenderUrl: uploadedRefs[0] ?? null,
          cacheKey
        });

        await updateGenerationJob(jobId, {
          status: "completed",
          attempts,
          result: {
            scenarioId: scenario.id,
            renderCount: scenario.renderUrls.length
          }
        });

        await saveAuditLog({
          projectId: input.projectId,
          actionType: "scenario_generated",
          actorType: "system",
          payload: {
            roomType,
            scenarioId: scenario.id,
            attempts
          }
        });

        results.push(scenario);
        completed = true;
      } catch (error) {
        lastError = error instanceof Error ? error.message : "Unknown error";
        if (attempts >= MAX_RETRIES) {
          await updateGenerationJob(jobId, {
            status: "failed",
            attempts,
            errorMessage: lastError
          });
        }
      }
    }

    if (!completed) {
      throw new Error(`Khong the tao render cho ${roomType}: ${lastError}`);
    }
  }

  return results;
}
