import "server-only";
import Stripe from "stripe";
import { brand } from "@/config/brand";
import { adminClient } from "@/lib/supabase/admin";
import type { PlanStatus, Profile } from "@/lib/types";
import { ApiError, must } from "./http";

const secretKey = () => process.env.STRIPE_SECRET_KEY;
export const billingReady = () => Boolean(secretKey() && process.env.STRIPE_PRICE_ID);

export function stripeClient() {
  const key = secretKey();
  if (!key) throw new ApiError(503, "Subscriptions aren't open yet. Please check back soon.");
  // Only the tests set this, to reach a stand-in for Stripe.
  const test = process.env.STRIPE_API_BASE ? new URL(process.env.STRIPE_API_BASE) : null;
  return new Stripe(key, test ? { host: test.hostname, port: test.port, protocol: "http" } : {});
}

const siteUrl = (path: string) => new URL(path, brand.url).toString();

/** What someone has used and has left. Administrators are never limited. */
export async function getPlan(profile: Pick<Profile, "id" | "role">): Promise<PlanStatus> {
  const [row] = must(await adminClient().rpc("plan_status", { p_user: profile.id })) as (Omit<PlanStatus, "limit" | "used"> & {
    used: number;
    token_limit: number | null;
  })[];
  if (!row) throw new ApiError(401, "Please sign in again.");
  const { token_limit, used, ...rest } = row;
  return { ...rest, used: Number(used), limit: profile.role === "admin" ? null : token_limit };
}

let price: { text: string; until: number } | null = null;
/** "$12 / month", read from Stripe so it can't disagree with what people are charged. */
export async function priceText(): Promise<string | null> {
  if (!billingReady()) return null;
  if (price && price.until > Date.now()) return price.text;
  const p = await stripeClient().prices.retrieve(process.env.STRIPE_PRICE_ID!);
  if (p.unit_amount === null || !p.recurring) throw new Error("STRIPE_PRICE_ID must be a fixed, recurring price.");
  const format = new Intl.NumberFormat("en-US", { style: "currency", currency: p.currency });
  const digits = format.resolvedOptions().maximumFractionDigits ?? 2;
  const amount = p.unit_amount / 10 ** digits;
  const text = `${format.format(amount).replace(/\.00$/, "")} / ${p.recurring.interval_count > 1 ? `${p.recurring.interval_count} ${p.recurring.interval}s` : p.recurring.interval}`;
  price = { text, until: Date.now() + 600_000 };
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
export async function startCheckout(profile: Profile): Promise<string> {
  if (!billingReady()) throw new ApiError(503, "Subscriptions aren't open yet. Please check back soon.");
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
    line_items: [{ price: process.env.STRIPE_PRICE_ID!, quantity: 1 }],
    subscription_data: { metadata: { user_id: profile.id } },
    success_url: `${siteUrl("/api/billing/return")}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: siteUrl("/chat"),
  });
  if (!session.url) throw new Error("Stripe returned no checkout address.");
  return session.url;
}

export async function openPortal(profile: Pick<Profile, "id">): Promise<string> {
  const stripe = stripeClient();
  const { data } = await adminClient().from("subscriptions").select("customer_id").eq("user_id", profile.id).maybeSingle();
  if (!data) throw new ApiError(404, "You don't have a subscription yet.");
  return (await stripe.billingPortal.sessions.create({ customer: data.customer_id, return_url: siteUrl("/chat") })).url;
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
  const item = sub.items.data.find((i) => i.price.id === process.env.STRIPE_PRICE_ID) ?? sub.items.data[0];
  const date = (seconds: number | undefined) => (seconds ? new Date(seconds * 1000).toISOString() : null);
  must(
    await db
      .from("subscriptions")
      .update({
        subscription_id: sub.id,
        status: sub.status,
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
