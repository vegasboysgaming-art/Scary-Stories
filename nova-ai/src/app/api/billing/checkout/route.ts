import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { startCheckout } from "@/lib/server/billing";
import { rateLimit, readJson, route } from "@/lib/server/http";

export const POST = route("billing", async (request) => {
  const { profile } = await requireUser();
  const { plan } = await readJson(request, z.object({ plan: z.string().max(40) }));
  await rateLimit(`billing:${profile.id}`, 60, 10, "Too many tries. Wait a minute and try again.");
  return Response.json({ url: await startCheckout(profile, plan) });
});
