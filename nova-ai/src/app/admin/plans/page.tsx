import { PlanManager } from "@/components/admin/plan-manager";
import { requireAdminPage } from "@/lib/server/admin-page";
import { getOffers, getPlans } from "@/lib/server/billing";

export default async function AdminPlansPage() {
  await requireAdminPage();
  const [plans, offers] = await Promise.all([getPlans(), getOffers()]);
  return <PlanManager plans={plans} prices={Object.fromEntries(offers.map((o) => [o.id, o.price]))} stripe={Boolean(process.env.STRIPE_SECRET_KEY)} />;
}
