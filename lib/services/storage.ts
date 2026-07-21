import { getEnv } from "@/lib/env";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

function parseDataUrl(dataUrl: string): { mimeType: string; data: Buffer } {
  const match = dataUrl.match(/^data:([^;,]+)(;base64)?,(.*)$/s);
  if (!match) {
    throw new Error("Invalid data URL");
  }

  const mimeType = match[1];
  const isBase64 = Boolean(match[2]);
  const payload = match[3];

  return {
    mimeType,
    data: isBase64 ? Buffer.from(payload, "base64") : Buffer.from(decodeURIComponent(payload), "utf8")
  };
}

export async function uploadGeneratedAsset(input: {
  projectId: string;
  fileName: string;
  contentType: string;
  data: Buffer;
}): Promise<string> {
  const db = getSupabaseAdmin();
  const env = getEnv();

  if (!db) {
    return `data:${input.contentType};base64,${input.data.toString("base64")}`;
  }

  const path = `${input.projectId}/${Date.now()}-${input.fileName}`;
  const { error } = await db.storage.from(env.SUPABASE_STORAGE_BUCKET).upload(path, input.data, {
    contentType: input.contentType,
    upsert: true
  });

  if (error) {
    throw error;
  }

  return `storage://${env.SUPABASE_STORAGE_BUCKET}/${path}`;
}

export async function uploadDataUrlAsset(input: {
  projectId: string;
  fileName: string;
  dataUrl: string;
}): Promise<string> {
  const parsed = parseDataUrl(input.dataUrl);
  return uploadGeneratedAsset({
    projectId: input.projectId,
    fileName: input.fileName,
    contentType: parsed.mimeType,
    data: parsed.data
  });
}

export async function resolveAssetUrl(assetRef: string, expiresIn = 3600): Promise<string> {
  if (assetRef.startsWith("data:")) {
    return assetRef;
  }

  if (!assetRef.startsWith("storage://")) {
    return assetRef;
  }

  const db = getSupabaseAdmin();
  if (!db) {
    return assetRef;
  }

  const env = getEnv();
  const withoutProtocol = assetRef.replace("storage://", "");
  const [bucket, ...rest] = withoutProtocol.split("/");
  const path = rest.join("/");

  const { data, error } = await db.storage.from(bucket || env.SUPABASE_STORAGE_BUCKET).createSignedUrl(path, expiresIn);

  if (error || !data?.signedUrl) {
    return assetRef;
  }

  return data.signedUrl;
}
