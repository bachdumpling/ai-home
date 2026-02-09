import { ok, parseJson, toApiError } from "@/lib/api";
import { runChatIntake } from "@/lib/services/intake";
import { parseChatSchema } from "@/lib/validators";
import { saveAuditLog, saveIntakeArtifact } from "@/lib/services/db";

export async function POST(request: Request) {
  try {
    const payload = await parseJson(request, parseChatSchema);
    const parsed = await runChatIntake({
      chatText: payload.chatText,
      screenshotUrls: payload.screenshotUrls
    });

    await saveIntakeArtifact({
      projectId: payload.projectId,
      artifactType: "chat",
      rawText: payload.chatText,
      rawUrls: payload.screenshotUrls,
      parsedPayload: parsed as unknown as Record<string, unknown>
    });

    await saveAuditLog({
      projectId: payload.projectId,
      actionType: "chat_parsed",
      actorType: "system",
      payload: {
        confidenceScore: parsed.confidenceScore,
        missingQuestionCount: parsed.missingQuestions.length
      }
    });

    return ok(parsed);
  } catch (error) {
    return toApiError(error);
  }
}
