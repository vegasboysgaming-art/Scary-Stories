import "server-only";
import { byRole } from "../inputs";
import type { MediaAdapter, MediaRequest, MediaResult } from "../types";

/** The two calls Higgsfield's own SDK makes: one to submit, one to ask how it's going. The key is "KEY_ID:KEY_SECRET". */
async function call(path: string, body?: unknown) {
  const response = await fetch(`${process.env.HIGGSFIELD_BASE_URL || "https://api.higgsfield.ai"}${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Key ${process.env.HIGGSFIELD_CREDENTIALS}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(60_000),
  });
  const data = await response.json().catch(() => ({}));
  // Higgsfield answers 403 when the account is out of credit.
  if (!response.ok) throw Object.assign(new Error(`Higgsfield answered ${response.status}`), { status: response.status === 403 ? 402 : response.status, body: data });
  return data as { status: string; request_id?: string; video?: { url: string } };
}

export const higgsfieldMedia: MediaAdapter = {
  async start(request: MediaRequest): Promise<MediaResult> {
    const { request_id: id } = await call("/v1/image2video/dop", {
      model: request.endpoint, prompt: request.prompt, input_images: [{ type: "image_url", image_url: byRole(request, "image")[0].url }],
    });
    return id ? { state: "running", job: { id } } : { state: "failed", message: "Higgsfield didn't accept this. Try again." };
  },

  async poll({ id }) {
    const now = await call(`/requests/${encodeURIComponent(id)}/status`);
    if (now.status === "completed" && now.video) return { state: "done", output: { url: now.video.url } };
    if (now.status === "nsfw") return { state: "failed", message: "Higgsfield's safety check declined this. Try a different description or image." };
    if (now.status === "failed" || now.status === "completed") return { state: "failed", message: "Higgsfield couldn't finish this one. Try again." };
    return { state: "running", job: { id } };
  },
};
