/** A refusal from the server. `code` says what kind, so the page can offer the right way forward. */
export class ApiFailure extends Error {
  constructor(message: string, public status: number, public code?: string, public detail?: { what?: string; rank?: number; gain?: string }) {
    super(message);
  }
}

/** Calls one of our own API routes. Throws an Error whose message can be shown to the user. */
export async function api<T = { ok: true }>(path: string, options: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? "GET",
      headers: options.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new Error("You seem to be offline. Check your connection and try again.");
  }
  const data = await response.json().catch(() => null);
  if (response.status === 401 && typeof window !== "undefined") {
    window.location.href = `/auth/expired?next=${encodeURIComponent(window.location.pathname)}`;
  }
  if (!response.ok) throw new ApiFailure(data?.error ?? "Something went wrong. Please try again.", response.status, data?.code, data?.detail);
  return data as T;
}

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong. Please try again.");

/** crypto.randomUUID only exists on https and localhost; this also works over a local network address. */
export function newId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
