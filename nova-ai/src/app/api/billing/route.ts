import { requireUser } from "@/lib/server/auth";
import { getPlan, priceText } from "@/lib/server/billing";
import { logError, route } from "@/lib/server/http";

export const GET = route("billing", async () => {
  const { profile } = await requireUser();
  const [plan, price] = await Promise.all([
    getPlan(profile),
    priceText().catch(async (error) => {
      await logError("billing", error);
      return null;
    }),
  ]);
  return Response.json({ plan, price }, { headers: { "Cache-Control": "no-store" } });
});
