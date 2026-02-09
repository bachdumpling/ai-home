import { NextResponse } from "next/server";
import { ZodError } from "zod";

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ ok: true, data }, init);
}

export function fail(message: string, status = 400, details?: unknown) {
  return NextResponse.json(
    {
      ok: false,
      error: {
        message,
        details
      }
    },
    { status }
  );
}

export async function parseJson<T>(request: Request, parser: { parse: (raw: unknown) => T }): Promise<T> {
  const raw = await request.json();
  return parser.parse(raw);
}

export function toApiError(error: unknown) {
  if (error instanceof ZodError) {
    return fail("Invalid request payload", 422, error.issues);
  }

  if (error instanceof Error) {
    return fail(error.message, 500);
  }

  return fail("Unknown server error", 500);
}
