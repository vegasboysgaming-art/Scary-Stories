import type { MediaModelOption, MediaTask, Plan, PlanFeature, PlanStatus, UsageLimit } from "./types";

/**
 * The quality system. Every tool, in the browser and on the server, asks these functions what a plan
 * can use, which setup is best and what it costs. The server's answer is the one that counts.
 */

/** Tools that need more than the Free plan. Which plans have them is set in Admin → Plans. */
export const FEATURES: Record<PlanFeature, { label: string; gain: string }> = {
  image_edit: { label: "Image editing", gain: "Change, erase and cut out parts of any picture." },
  image_to_video: { label: "Image to video", gain: "Bring your own pictures to life." },
  audio_clean: { label: "Voice clean-up", gain: "Remove noise and music from behind a voice." },
  sound_effects: { label: "AI sound effects", gain: "Make any sound you can describe." },
  music: { label: "Music", gain: "Make songs and instrumentals." },
  image_enhance: { label: "Upscaling and restoring", gain: "Enlarge pictures with real detail and repair old photos." },
  character_video: { label: "Characters in video", gain: "Keep the same character from shot to shot." },
  motion: { label: "Motion transfer", gain: "Make your character move the way another video moves." },
  video_edit: { label: "AI video editing", gain: "Change what's in a video or remove its background." },
  emotions: { label: "Emotions", gain: "Choose how each line is performed." },
  characters: { label: "Saved characters", gain: "Keep the same voices in every episode." },
  story_voices: { label: "Story voices", gain: "Turn a script into a full cast recording." },
  video_enhance: { label: "Video upscaling", gain: "Make footage larger, sharper and cleaner." },
  voice_design: { label: "Voice design", gain: "Create a brand-new voice from a description." },
};

export const TASK_FEATURE: Partial<Record<MediaTask, PlanFeature>> = {
  edit: "image_edit", erase: "image_edit", erase_prompt: "image_edit", remove_background: "image_edit", upscale: "image_enhance", enhance: "image_enhance",
  image_to_video: "image_to_video", reference_to_video: "character_video", motion: "motion", edit_video: "video_edit", remove_video_background: "video_edit",
  upscale_video: "video_enhance", isolate: "audio_clean", sound_effect: "sound_effects", music: "music",
};

export const RANK_NAMES = ["Free", "Pro", "Creator", "Ultra"];
export const TOP_RANK = 3;

export interface Choice {
  resolution?: string;
  duration?: number;
}

type Access = Pick<PlanStatus, "rank" | "features">;

const settingRank = (m: MediaModelOption, resolution?: string) => (resolution === undefined ? 0 : (m.settingRanks[resolution] ?? 0));
/** Lengths are thresholds: "10": 1 means ten seconds or more needs Pro. */
const durationRank = (m: MediaModelOption, seconds?: number) =>
  Math.max(0, ...Object.entries(m.settingRanks).map(([k, rank]) => (seconds !== undefined && /^\d+$/.test(k) && Number(k) <= seconds ? rank : 0)));

/** The lowest plan rank that covers this model with these settings. */
export const rankFor = (m: MediaModelOption, choice: Choice = {}) => Math.max(m.rank, settingRank(m, choice.resolution), durationRank(m, choice.duration));

export const hasFeature = (plan: Access, task: MediaTask) => {
  const feature = TASK_FEATURE[task];
  return !feature || plan.features.includes(feature);
};

/** The highest resolution a plan can use. Resolutions are listed from lowest to highest. */
export const bestResolution = (m: MediaModelOption, rank: number) => m.options.resolutions?.filter((r) => settingRank(m, r) <= rank).at(-1);

/** Models that can do the task on this plan, best first: the ones that need the highest plan, then the administrator's order. */
export function eligible(models: MediaModelOption[], task: MediaTask, plan: Access) {
  if (!hasFeature(plan, task)) return [];
  return models
    .filter((m) => m.ready && m.tasks.includes(task) && m.rank <= plan.rank)
    // A song model that can't work without lyrics is never the automatic choice while another will do.
    .sort((a, b) => +(a.options.lyrics === "required") - +(b.options.lyrics === "required") || b.rank - a.rank || a.sort - b.sort);
}

/** What a request costs in credits. Always a whole number, and never less than one. */
export function creditCost(m: MediaModelOption, request: Choice & { characters?: number; seconds?: number }) {
  const seconds = request.duration ?? request.seconds;
  const units =
    m.unit === "second" ? (seconds ?? 5)
    : m.unit === "minute" ? Math.max(1, Math.ceil((seconds ?? 60) / 60))
    : m.unit === "1k_characters" ? (request.characters ?? 0) / 1000
    : 1;
  const resolution = request.resolution ?? m.options.resolutions?.[0];
  return Math.max(1, Math.ceil(Number((m.credits * units * (resolution ? (m.factors[resolution] ?? 1) : 1)).toFixed(4))));
}

export const RESOLUTION_NAMES: Record<string, string> = {
  low: "Draft quality", medium: "Standard quality", high: "High quality", xhigh: "Extra-high quality", max: "Maximum quality",
  "2x": "2× larger", "4x": "4× larger",
};
export const resolutionName = (r: string) => RESOLUTION_NAMES[r] ?? r;

export const LIMIT_NAMES: Record<UsageLimit["id"], string> = { session: "5-hour limit", week: "Weekly limit", month: "Monthly limit" };

/** "2 hours 5 minutes", until a limit refills. Relative, so it's right in every time zone. */
export function until(date: string | null, now = Date.now()) {
  const minutes = Math.max(1, Math.ceil((Date.parse(date ?? "") - now) / 60_000)) || 1;
  const say = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;
  const [days, hours] = [Math.floor(minutes / 1440), Math.floor((minutes % 1440) / 60)];
  if (days) return hours ? `${say(days, "day")} ${say(hours, "hour")}` : say(days, "day");
  return [hours && say(hours, "hour"), minutes % 60 && say(minutes % 60, "minute")].filter(Boolean).join(" ");
}

/** The limit that has run out, said in a sentence. */
export function usedUp(plan: PlanStatus) {
  const out = plan.limits.filter((l) => l.used >= l.limit).sort((a, b) => Date.parse(b.resets ?? "") - Date.parse(a.resets ?? ""))[0];
  return out ? `You've reached your ${LIMIT_NAMES[out.id].toLowerCase()}. It resets in ${until(out.resets)}.` : "You've used your credits.";
}

/** What's left for a film. It can pause at the 5-hour limit and carry on later, so only the longer limits count. */
export const filmCredits = (plan: PlanStatus) =>
  plan.limits.filter((l) => l.id !== "session").reduce((least, l) => Math.min(least, Math.max(0, l.limit - l.used)), Infinity);

/** What a plan allows, in words. */
export function allowance(p: Pick<Plan, "session_credits" | "week_credits" | "credits">) {
  const parts = ([[p.session_credits, "every 5 hours"], [p.week_credits, "a week"], [p.credits, "a month"]] as const).filter(([n]) => n !== null);
  if (!parts.length) return "No credit limit";
  return `${parts.map(([n, per]) => `${n!.toLocaleString("en-US")} ${per}`).join(", up to ").replace(/^([\d,]+)/, "$1 credits")}`;
}
