import { listProviderModels } from "@/lib/ai";
import { isProviderConfigured, PROVIDERS } from "@/lib/ai/registry";
import { requireAdmin } from "@/lib/server/auth";
import { ApiError, route } from "@/lib/server/http";
import type { Provider } from "@/lib/types";

/** The models this provider currently offers to the configured key. */
export const GET = route<{ provider: string }>("admin", async (_request, { params }) => {
  await requireAdmin();
  const provider = (await params).provider as Provider;
  if (!Object.hasOwn(PROVIDERS, provider)) throw new ApiError(404, "Unknown provider.");
  if (!isProviderConfigured(provider)) throw new ApiError(400, `Set ${PROVIDERS[provider].envVar} on the server first.`);
  try {
    return Response.json({ models: await listProviderModels(provider) });
  } catch (error) {
    throw new ApiError(502, `${PROVIDERS[provider].label} said: ${error instanceof Error ? error.message.slice(0, 300) : "unknown error"}`);
  }
});
