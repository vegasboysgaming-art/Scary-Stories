import "server-only";
import Stripe from "stripe";
import { brand } from "@/config/brand";
import { FEATURES } from "@/lib/plans";
import { adminClient } from "@/lib/supabase/admin";
import type { Offer, Plan, PlanStatus, Profile } from "@/lib/types";
import { isOwner } from "./auth";
import { ApiError, logError, must } from "./http";

const secretKey = () => process.env.STRIPE_SECRET_KEY;

export async function getPlans(): Promise<Plan[]> {
  const plans = must(await adminClient().from("plans").select("*").order("rank")) as Plan[];
  // The environment variable is a shortcut for sites that only sell Pro.
  return plans.map((p) => ({ ...p, stripe_price_id: p.stripe_price_id ?? (p.id === "pro" ? process.env.STRIPE_PRICE_ID || null : null) }));
}

/** What's on sale, with prices read from Stripe. `price` is null when a plan can't be bought yet. */
export async function getOffers(): Promise<Offer[]> {
  const plans = (await getPlans()).filter((p) => p.enabled || p.id === "free");
  return Promise.all(
    plans.map(async ({ stripe_price_id, ...plan }) => ({
      ...plan,
      price: await priceText(stripe_price_id).catch(async (error) => {
        await logError("billing", error);
        return null;
      }),
    })),
  );
}

export function stripeClient() {
  const key = secretKey();
  if (!key) throw new ApiError(503, "Subscriptions aren't open yet. Please check back soon.");
  // Only the tests set this, to reach a stand-in for Stripe.
  const test = process.env.STRIPE_API_BASE ? new URL(process.env.STRIPE_API_BASE) : null;
  return new Stripe(key, test ? { host: test.hostname, port: test.port, protocol: "http" } : {});
}

const siteUrl = (path: string) => new URL(path, brand.url).toString();

/** What someone has used and has left. Administrators are never limited, and the owner has the top plan without paying. */
export async function getPlan(profile: Pick<Profile, "id" | "role" | "email">): Promise<PlanStatus> {
  const [row] = must(await adminClient().rpc("plan_status", { p_user: profile.id })) as (Omit<PlanStatus, "limit"> & { credit_limit: number | null })[];
  if (!row) throw new ApiError(401, "Please sign in again.");
  const { credit_limit, used, ...rest } = row;
  const admin = profile.role === "admin";
  const owner = admin && isOwner(profile.email);
  const top = owner ? (await getPlans()).at(-1) : undefined;
  return {
    ...rest,
    used: Number(used),
    storage_used: Number(rest.storage_used),
    limit: admin ? null : credit_limit,
    ...(admin ? { limits: [], resets: null } : {}),
    ...(admin ? { rank: 9, storage_limit_mb: null, features: Object.keys(FEATURES) as PlanStatus["features"], max_batch: 4, max_parallel: 20, priority: 100, max_output: null, plan_name: "Administrator" } : {}),
    ...(top ? { plan: top.id, plan_name: top.name, complimentary: true, payment_problem: false, owner: true } : {}),
  };
}

const prices = new Map<string, { text: string; until: number }>();
/** "$12 / month", read from Stripe so it can't disagree with what people are charged. */
async function priceText(id: string | null): Promise<string | null> {
  if (!id || !secretKey()) return null;
  const known = prices.get(id);
  if (known && known.until > Date.now()) return known.text;
  const p = await stripeClient().prices.retrieve(id);
  if (p.unit_amount === null || !p.recurring) throw new Error(`The Stripe price ${id} must be a fixed, recurring price.`);
  const format = new Intl.NumberFormat("en-US", { style: "currency", currency: p.currency });
  const digits = format.resolvedOptions().maximumFractionDigits ?? 2;
  const amount = p.unit_amount / 10 ** digits;
  const text = `${format.format(amount).replace(/\.00$/, "")} / ${p.recurring.interval_count > 1 ? `${p.recurring.interval_count} ${p.recurring.interval}s` : p.recurring.interval}`;
  prices.set(id, { text, until: Date.now() + 600_000 });
  return text;
}

const OPEN = ["active", "trialing", "past_due", "unpaid", "incomplete"];

async function customerFor(stripe: Stripe, profile: Profile): Promise<string> {
  const db = adminClient();
  const read = async () =>
    (await db.from("subscriptions").select("customer_id").eq("user_id", profile.id).maybeSingle()).data?.customer_id as string | undefined;
  const known = await read();
  if (known) return known;
  const customer = await stripe.customers.create(
    { email: profile.email, metadata: { user_id: profile.id } },
    // Two quick clicks must not create two customers.
    { idempotencyKey: `customer-${profile.id}` },
  );
  const { error } = await db.from("subscriptions").insert({ user_id: profile.id, customer_id: customer.id });
  // Losing a race to another tab is fine, as long as the saved customer really is this person's.
  const saved = error ? await read() : customer.id;
  if (!saved) throw new Error(`Database: ${error?.message}`);
  return saved;
}

/** Where to send someone who wants to subscribe. */
export async function startCheckout(profile: Profile, planId: string): Promise<string> {
  if (profile.role === "admin" && isOwner(profile.email)) throw new ApiError(409, "You own this site, so everything is already yours for free.");
  const price = (await getPlans()).find((p) => p.id === planId && p.enabled)?.stripe_price_id;
  if (!price || !secretKey()) throw new ApiError(503, "This plan isn't on sale yet. Please check back soon.");
  const stripe = stripeClient();
  const customer = await customerFor(stripe, profile);

  const existing = (await stripe.subscriptions.list({ customer, status: "all", limit: 20 })).data.find((s) => OPEN.includes(s.status));
  if (existing) {
    await syncSubscription(existing.id);
    if (existing.status !== "incomplete") return openPortal(profile);
  }
  // An abandoned checkout in another tab could otherwise still be paid, making two subscriptions.
  for (const s of (await stripe.checkout.sessions.list({ customer, status: "open", limit: 20 })).data) {
    await stripe.checkout.sessions.expire(s.id);
  }
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer,
    client_reference_id: profile.id,
    line_items: [{ price, quantity: 1 }],
    subscription_data: { metadata: { user_id: profile.id } },
    success_url: `${siteUrl("/api/billing/return")}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: siteUrl("/plans"),
  });
  if (!session.url) throw new Error("Stripe returned no checkout address.");
  return session.url;
}

export async function openPortal(profile: Pick<Profile, "id">): Promise<string> {
  const stripe = stripeClient();
  const { data } = await adminClient().from("subscriptions").select("customer_id").eq("user_id", profile.id).maybeSingle();
  if (!data) throw new ApiError(404, "You don't have a subscription yet.");
  return (await stripe.billingPortal.sessions.create({ customer: data.customer_id, return_url: siteUrl("/plans") })).url;
}

/** Copies a subscription's current state from Stripe. Reading it fresh makes late or repeated notices harmless. */
export async function syncSubscription(id: string) {
  const db = adminClient();
  const sub = await stripeClient().subscriptions.retrieve(id);
  const customer = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const { data: row } = await db.from("subscriptions").select("user_id, subscription_id, status").eq("customer_id", customer).maybeSingle();
  if (!row) return; // Another product on the same Stripe account, or a deleted user.
  // The end of an old subscription must not switch off a newer one.
  if (row.subscription_id && row.subscription_id !== sub.id && OPEN.includes(row.status) && !["active", "trialing"].includes(sub.status)) return;
  const plans = await getPlans();
  const planOf = (priceId: string) => plans.find((p) => p.stripe_price_id === priceId)?.id;
  const item = sub.items.data.find((i) => planOf(i.price.id)) ?? sub.items.data[0];
  const planId = item && planOf(item.price.id);
  // A price nobody has linked to a plan. Keep the plan we knew rather than guess.
  if (item && !planId) await logError("billing", new Error(`Stripe price ${item.price.id} isn't linked to a plan in Admin → Plans.`));
  const date = (seconds: number | undefined) => (seconds ? new Date(seconds * 1000).toISOString() : null);
  must(
    await db
      .from("subscriptions")
      .update({
        subscription_id: sub.id,
        status: sub.status,
        ...(planId ? { plan_id: planId } : {}),
        period_start: date(item?.current_period_start),
        period_end: date(item?.current_period_end),
        cancels: sub.cancel_at_period_end || sub.cancel_at !== null,
        updated_at: new Date().toISOString(),
      })
      .eq("customer_id", customer)
      .select("user_id"),
  );
}

/** Ends any subscription straight away, so a deleted account is never charged again. */
export async function closeBilling(userId: string) {
  const { data, error } = await adminClient().from("subscriptions").select("customer_id").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(`Database: ${error.message}`);
  if (!data) return;
  try {
    await stripeClient().customers.del(data.customer_id);
  } catch (e) {
    if (e instanceof Stripe.errors.StripeInvalidRequestError && e.code === "resource_missing") return;
    throw e;
  }
}

/** Past invoices, straight from Stripe. */
export async function billingHistory(profile: Pick<Profile, "id">) {
  const { data } = await adminClient().from("subscriptions").select("customer_id").eq("user_id", profile.id).maybeSingle();
  if (!data || !secretKey()) return [];
  const invoices = await stripeClient().invoices.list({ customer: data.customer_id, limit: 24 });
  return invoices.data
    .filter((i) => i.status && i.status !== "draft")
    .map((i) => {
      const format = new Intl.NumberFormat("en-US", { style: "currency", currency: i.currency });
      return {
        id: i.id, date: new Date(i.created * 1000).toISOString(), status: i.status as string, url: i.hosted_invoice_url ?? null,
        amount: format.format(i.total / 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2)),
      };
    });
}

/** Creates a Stripe price for a plan, so administrators can set prices without leaving this site. */
export async function createPrice(plan: Plan, price: { amount: number; currency: string; interval: "month" | "year" }) {
  const digits = new Intl.NumberFormat("en-US", { style: "currency", currency: price.currency }).resolvedOptions().maximumFractionDigits ?? 2;
  const made = await stripeClient().prices.create({
    currency: price.currency, unit_amount: Math.round(price.amount * 10 ** digits), recurring: { interval: price.interval },
    product_data: { name: `${brand.name} ${plan.name}` }, metadata: { plan: plan.id },
  });
  return made.id;
}
