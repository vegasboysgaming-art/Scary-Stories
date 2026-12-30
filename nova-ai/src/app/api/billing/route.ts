import { requireUser } from "@/lib/server/auth";
import { billingHistory, getOffers, getPlan } from "@/lib/server/billing";
import { logError, route } from "@/lib/server/http";

export const GET = route("billing", async () => {
  const { profile } = await requireUser();
  const [plan, offers, invoices] = await Promise.all([
    getPlan(profile),
    getOffers(),
    billingHistory(profile).catch(async (error) => {
      await logError("billing", error);
      return [];
    }),
  ]);
  return Response.json({ plan, offers, invoices }, { headers: { "Cache-Control": "no-store" } });
});
