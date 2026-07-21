import { z } from "zod";

const booleanFromEnv = z.preprocess((value) => {
  if (typeof value !== "string") {
    return value;
  }

  const normalized = value.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) {
    return true;
  }

  if (["0", "false", "no", "off", ""].includes(normalized)) {
    return false;
  }

  return value;
}, z.boolean());

const envSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url().optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  SUPABASE_STORAGE_BUCKET: z.string().default("ai-home-assets"),
  GOOGLE_API_KEY: z.string().optional(),
  MODEL_TEXT_EXTRACTION: z.string().default("gemini-1.5-flash"),
  MODEL_VISION_EXTRACTION: z.string().default("gemini-1.5-flash"),
  MODEL_IMAGE_GENERATION: z.string().default("gemini-3-pro-image-preview,gemini-2.5-flash-image"),
  MAX_GENERATIONS_PER_PROJECT: z.coerce.number().default(40),
  GENERATE_IMAGE_MOCK: booleanFromEnv.default(false)
});

export type AppEnv = z.infer<typeof envSchema>;

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (cachedEnv) {
    return cachedEnv;
  }

  cachedEnv = envSchema.parse(process.env);
  return cachedEnv;
}

export function hasSupabaseConfig(): boolean {
  const env = getEnv();
  return Boolean(env.NEXT_PUBLIC_SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);
}
