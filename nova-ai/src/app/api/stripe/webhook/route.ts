import type Stripe from "stripe";
import { stripeClient, syncSubscription } from "@/lib/server/billing";
import { ApiError, route } from "@/lib/server/http";

/** Stripe reports renewals, failed payments and cancellations here. Only signed messages are believed. */
export const POST = route("billing", async (request) => {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) throw new ApiError(503, "STRIPE_WEBHOOK_SECRET is not set.");
  let event: Stripe.Event;
  try {
    event = await stripeClient().webhooks.constructEventAsync(await request.text(), request.headers.get("stripe-signature") ?? "", secret);
  } catch {
    throw new ApiError(400, "Invalid signature.");
  }
  if (event.type.startsWith("customer.subscription.")) await syncSubscription((event.data.object as Stripe.Subscription).id);
  return Response.json({ received: true });
});
