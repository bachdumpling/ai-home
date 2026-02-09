import { ok, parseJson, toApiError } from "@/lib/api";
import { listStylePresets, saveAuditLog, upsertStylePreset } from "@/lib/services/db";
import { upsertStylePresetSchema } from "@/lib/validators";

export async function GET() {
  try {
    const styles = await listStylePresets();
    return ok(styles);
  } catch (error) {
    return toApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const payload = await parseJson(request, upsertStylePresetSchema);
    const style = await upsertStylePreset(payload);

    await saveAuditLog({
      actionType: "style_upserted",
      actorType: "user",
      payload: {
        styleId: style.id,
        promptVersion: style.promptVersion
      }
    });

    return ok(style);
  } catch (error) {
    return toApiError(error);
  }
}
