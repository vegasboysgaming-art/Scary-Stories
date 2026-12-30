import "server-only";
import { RANK_NAMES } from "@/lib/plans";
import type { PlanFeature } from "@/lib/types";
import { getPlans } from "./billing";
import { ApiError } from "./http";

/** The lowest plan that has a feature, as administrators have set it. */
export async function rankWith(feature: PlanFeature) {
  return (await getPlans()).find((p) => p.enabled && p.features.includes(feature))?.rank ?? RANK_NAMES.length - 1;
}

/** Refuses something a higher plan has, and says which one and what it adds. */
export const locked = (what: string, rank: number, gain: string) =>
  new ApiError(402, `${what} comes with ${RANK_NAMES[rank] ?? "a higher plan"}.${gain ? ` ${gain}` : ""}`, "upgrade", { what, rank, gain });
