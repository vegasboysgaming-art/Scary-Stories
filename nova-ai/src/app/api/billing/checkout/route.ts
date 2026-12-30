import { requireUser } from "@/lib/server/auth";
import { startCheckout } from "@/lib/server/billing";
import { rateLimit, route } from "@/lib/server/http";

export const POST = route("billing", async () => {
  const { profile } = await requireUser();
  await rateLimit(`billing:${profile.id}`, 60, 10, "Too many tries. Wait a minute and try again.");
  return Response.json({ url: await startCheckout(profile) });
});
