import { fail, ok, toApiError } from "@/lib/api";
import { getProject } from "@/lib/services/db";
import { resolveAssetUrl, uploadGeneratedAsset } from "@/lib/services/storage";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

interface Params {
  params: {
    id: string;
  };
}

function extensionFromMime(mimeType: string): string {
  if (mimeType === "image/jpeg") {
    return "jpg";
  }

  if (mimeType === "image/svg+xml") {
    return "svg";
  }

  const extension = mimeType.split("/")[1] ?? "png";
  return extension.toLowerCase();
}

export async function POST(request: Request, { params }: Params) {
  try {
    const project = await getProject(params.id);
    if (!project) {
      return fail("Project không tồn tại", 404);
    }

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return fail("Thiếu file upload", 422);
    }

    if (!file.type.startsWith("image/")) {
      return fail("Chỉ hỗ trợ upload ảnh", 422);
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return fail("Ảnh vượt quá 10MB", 422);
    }

    const purposeRaw = formData.get("purpose");
    const purpose = typeof purposeRaw === "string" && purposeRaw.trim().length > 0 ? purposeRaw.trim() : "image";
    const fileName = `${purpose}.${extensionFromMime(file.type)}`;
    const data = Buffer.from(await file.arrayBuffer());

    const assetRef = await uploadGeneratedAsset({
      projectId: params.id,
      fileName,
      contentType: file.type,
      data
    });

    const url = await resolveAssetUrl(assetRef, 24 * 3600);

    return ok({
      assetRef,
      url,
      contentType: file.type,
      size: file.size,
      fileName
    });
  } catch (error) {
    return toApiError(error);
  }
}
