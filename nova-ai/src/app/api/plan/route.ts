import { requireUser } from "@/lib/server/auth";
import { getPlan } from "@/lib/server/billing";
import { route } from "@/lib/server/http";

export const GET = route("plan", async () => {
  const { profile } = await requireUser();
  return Response.json({ plan: await getPlan(profile) }, { headers: { "Cache-Control": "no-store" } });
});
