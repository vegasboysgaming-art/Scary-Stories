import "server-only";
import { completeText, costOf } from "@/lib/ai";
import { CHECK_PROMPT, plainlyForbidden, readVerdict, RULES, type RuleKey } from "@/lib/ai/rules";
import { adminClient } from "@/lib/supabase/admin";
import { recordUsage } from "./chat";
import { ApiError, logError } from "./http";
import { getSettings, getUsableModels } from "./settings";

const CHUNK = 30_000;

/**
 * Stops anything against the rules before it reaches an image, video, voice or music provider, or other people.
 * It applies to everyone, the owner included. If the check can't run, nothing is made.
 */
export async function checkContent(userId: string, area: string, parts: (string | null | undefined)[], options: { photo?: boolean } = {}) {
  const text = parts.map((p) => p?.trim()).filter(Boolean).join("\n");
  if (!text) return;
  if (plainlyForbidden(text)) return refuse(userId, area, "minors", text);
  const chunks = Array.from({ length: Math.ceil(text.length / CHUNK) }, (_, i) => text.slice(i * CHUNK, (i + 1) * CHUNK + 500));
  const verdicts = await Promise.all(chunks.map((c) => judge(userId, area, c, options.photo ?? false)));
  const broken = verdicts.find((v) => v !== "ok");
  if (broken) await refuse(userId, area, broken as RuleKey | "declined", text);
}

async function judge(userId: string, area: string, text: string, photo: boolean): Promise<"ok" | RuleKey | "declined"> {
  const [settings, models] = await Promise.all([getSettings(), getUsableModels()]);
  const model = models.find((m) => m.id === settings.utility_model_id) ?? models[0];
  if (!model) throw new ApiError(503, "This needs a chat model for its safety check. The administrator can add one.", "setup");
  // The closing tag can't be faked from inside the request.
  const prompt = `Making: ${area}. Photo attached: ${photo ? "yes" : "no"}.\n<request>\n${text.replace(/<\/?\s*request\b/gi, "‹request")}\n</request>`;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const { text: reply, usage, refused } = await completeText({ model, system: CHECK_PROMPT, prompt, maxOutputTokens: 2_000, signal: AbortSignal.timeout(25_000) });
      await recordUsage({ userId, model, kind: "safety", usage, cost: costOf(model, usage) });
      if (refused) return "declined";
      const verdict = readVerdict(reply);
      if (verdict) return verdict;
    } catch (error) {
      if (attempt) await logError("safety", error, { userId });
    }
  }
  throw new ApiError(503, "The safety check couldn't run just now, so nothing was made. Try again in a moment.");
}

async function refuse(userId: string, area: string, rule: RuleKey | "declined", text: string): Promise<never> {
  const { error } = await adminClient().from("safety_blocks").insert({ user_id: userId, area, rule, excerpt: text.slice(0, 300) });
  if (error) await logError("safety", new Error(error.message), { userId });
  if (rule === "self_harm") {
    throw new ApiError(422, "NOVA can't make this. If you're thinking about hurting yourself, please contact your local emergency number, a crisis line or someone you trust now.", "safety");
  }
  throw new ApiError(422, rule === "declined" ? "This is against the rules, so nothing was made. Try a different idea." : `This is against the rules on ${RULES[rule].label.toLowerCase()}, so nothing was made. Try a different idea.`, "safety");
}
