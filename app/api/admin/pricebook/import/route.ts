import { ok, parseJson, toApiError } from "@/lib/api";
import { importPricebookItems, listPricebookItems, saveAuditLog } from "@/lib/services/db";
import { importPricebookSchema } from "@/lib/validators";

export async function GET() {
  try {
    const items = await listPricebookItems();
    return ok(items);
  } catch (error) {
    return toApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const payload = await parseJson(request, importPricebookSchema);
    const count = await importPricebookItems(payload.items);

    await saveAuditLog({
      actionType: "pricebook_imported",
      actorType: "user",
      payload: {
        itemCount: count
      }
    });

    return ok({ imported: count });
  } catch (error) {
    return toApiError(error);
  }
}
