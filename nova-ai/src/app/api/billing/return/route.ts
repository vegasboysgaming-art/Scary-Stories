import { NextResponse } from "next/server";
import { brand } from "@/config/brand";
import { requireUser } from "@/lib/server/auth";
import { stripeClient, syncSubscription } from "@/lib/server/billing";
import { logError } from "@/lib/server/http";

/** Stripe sends people here after paying. Checks the payment itself, so the plan starts without waiting for the webhook. */
export async function GET(request: Request) {
  try {
    const { profile } = await requireUser();
    const id = new URL(request.url).searchParams.get("session_id") ?? "";
    const session = await stripeClient().checkout.sessions.retrieve(id);
    if (session.client_reference_id === profile.id && session.subscription) {
      await syncSubscription(typeof session.subscription === "string" ? session.subscription : session.subscription.id);
    }
  } catch (error) {
    await logError("billing", error);
  }
  return NextResponse.redirect(new URL("/plans?plan=updated", brand.url));
}
