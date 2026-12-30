import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { adminClient } from "@/lib/supabase/admin";

/** An error whose message is safe and useful to show to the person using the app. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    /** Lets the browser react to a particular problem. */
    public code?: string,
    /** What the upgrade screen shows. */
    public detail?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export async function logError(
  source: string,
  error: unknown,
  extra: { userId?: string | null; detail?: Record<string, unknown> } = {},
) {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : JSON.stringify(error);
  console.error(`[${source}]`, error);
  try {
    await adminClient()
      .from("error_logs")
      .insert({
        source,
        message: message.slice(0, 2000),
        user_id: extra.userId ?? null,
        detail: {
          ...extra.detail,
          ...(error instanceof Error && error.stack ? { stack: error.stack.slice(0, 4000) } : {}),
        },
      });
  } catch (loggingError) {
    console.error("[error-log] could not be written", loggingError);
  }
}

type Handler<P> = (request: Request, context: { params: Promise<P> }) => Promise<Response>;

/** Wraps a route handler: known errors become tidy JSON, unknown ones are logged for the admin. */
export function route<P = Record<string, never>>(source: string, handler: Handler<P>): Handler<P> {
  return async (request, context) => {
    try {
      return await handler(request, context);
    } catch (error) {
      if (error instanceof ApiError) {
        return NextResponse.json({ error: error.message, code: error.code, detail: error.detail }, { status: error.status });
      }
      if (error instanceof z.ZodError) {
        const issue = error.issues[0];
        const where = issue?.path.length ? `${issue.path.join(".")}: ` : "";
        return NextResponse.json({ error: `${where}${issue?.message ?? "Invalid request."}` }, { status: 400 });
      }
      await logError(source, error);
      return NextResponse.json({ error: "Something went wrong on our side. Please try again." }, { status: 500 });
    }
  };
}

export async function readJson<T extends z.ZodType>(request: Request, schema: T): Promise<z.infer<T>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new ApiError(400, "The request body is not valid JSON.");
  }
  return schema.parse(body);
}

/** Unwraps a Supabase result, throwing on error so callers can't ignore it. */
export function must<T>(result: { data: T; error: { message: string; code?: string } | null }): NonNullable<T> {
  if (result.error) throw new Error(`Database: ${result.error.message} (${result.error.code ?? "no code"})`);
  return result.data as NonNullable<T>;
}

export async function rateLimit(key: string, windowSeconds: number, max: number, message: string) {
  const allowed = must(
    await adminClient().rpc("hit_rate_limit", { p_key: key, p_window_seconds: windowSeconds, p_max: max }),
  );
  if (allowed) return;
  // The owner has no usage limits. Loaded here because auth.ts needs this file.
  const { getSession, isOwner } = await import("./auth");
  const session = await getSession().catch(() => null);
  if (session?.profile.role === "admin" && isOwner(session.profile.email)) return;
  throw new ApiError(429, message);
}
