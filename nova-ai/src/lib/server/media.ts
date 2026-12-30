import "server-only";
import { cache } from "react";
import { extensionOf, imageSize, sniffMedia } from "@/lib/media/inputs";
import { MEDIA_PROVIDERS, mediaReady } from "@/lib/media/registry";
import type { MediaModel, MediaOutput, MediaRequest, MediaResult } from "@/lib/media/types";
import { adminClient } from "@/lib/supabase/admin";
import { fullDate } from "@/lib/format";
import type { AudioItem, Timeline } from "@/lib/timeline";
import type { Creation, MediaKind, MediaModelOption, MediaTask, PlanStatus, Profile } from "@/lib/types";
import { editSound, measure, mixSound, render, reshape, soundOf, type SoundEdit } from "./ffmpeg";
import { ApiError, logError, must } from "./http";

export const CREATIONS = "creations";
export const CREATION_COLUMNS =
  "id, folder_id, kind, tool, title, prompt, status, progress, error, provider, model_name, params, mime, bytes, width, height, duration, film_id, part, created_at, updated_at";
/** Longer than any provider takes. After this a job is given up on and refunded. */
const GIVE_UP_MS = 45 * 60_000;
const MAX_OUTPUT_BYTES = 500_000_000;

export const getMediaModels = cache(async (): Promise<MediaModel[]> => {
  const rows = must(await adminClient().from("media_models").select("*").order("sort_order")) as MediaModel[];
  return rows.map((m) => ({ ...m, credits: Number(m.credits), price_usd: m.price_usd === null ? null : Number(m.price_usd) }));
});

export const toMediaOption = (m: MediaModel): MediaModelOption => ({
  id: m.id, name: m.name, description: m.description, provider: MEDIA_PROVIDERS[m.provider].label, kind: m.kind,
  tasks: Object.keys(m.endpoints) as MediaTask[], options: m.options, rank: m.min_rank, settingRanks: m.setting_ranks,
  credits: m.credits, factors: m.factors, unit: m.unit, sort: m.sort_order, ready: m.enabled && mediaReady(m.provider),
});

export interface JobRow {
  id: string;
  user_id: string;
  kind: MediaKind;
  tool: string;
  prompt: string;
  status: string;
  /** "nova" for work done on this server. */
  provider: MediaModel["provider"] | "nova";
  model_id: string;
  params: Record<string, unknown>;
  job: { request?: StoredRequest; local?: LocalJob; provider?: Record<string, string>; strikes?: number } | null;
  charge_id: string | null;
  film_id: string | null;
  part: string | null;
  created_at: string;
  started_at: string | null;
  updated_at: string;
}
/** Work this server does itself, with no provider and no charge. */
export type LocalJob =
  | { do: "sound"; id: string; edit: SoundEdit }
  | { do: "render"; timeline: Timeline }
  | { do: "mix"; audio: AudioItem[] }
  | { do: "reshape"; id: string; size: [number, number]; fps?: number; fit: "cover" | "contain" }
  | { do: "film"; step: "shot" | "preview" | "cut" | "final" };
/** A request with its files left in storage. */
export type StoredRequest = Omit<MediaRequest, "inputs"> & { inputs: { role: MediaRequest["inputs"][number]["role"]; path: string; mime: string }[] };

const JOB_COLUMNS = "id, user_id, kind, tool, prompt, status, provider, model_id, params, job, charge_id, film_id, part, created_at, started_at, updated_at";

/** Takes the job for this process, so a browser and the scheduled sweep can't both finish it. */
async function lock(id: string, status: string, seconds: number): Promise<JobRow | null> {
  const now = new Date();
  const { data, error } = await adminClient()
    .from("creations")
    .update({ locked_until: new Date(now.getTime() + seconds * 1000).toISOString() })
    .eq("id", id)
    .eq("status", status)
    .or(`locked_until.is.null,locked_until.lt.${now.toISOString()}`)
    .select(JOB_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Database: ${error.message}`);
  return data as JobRow | null;
}

const labelOf = (provider: JobRow["provider"]) => (provider === "nova" ? "This site" : MEDIA_PROVIDERS[provider].label);

/** Starts as many waiting jobs as there's room for, highest plan first, and carries on as they finish. */
export async function dispatch(): Promise<void> {
  const ids = must(await adminClient().rpc("take_jobs")) as unknown as string[];
  if (!ids.length) return;
  await Promise.all(ids.map((id) => runJob(id).catch((e) => logError("jobs", e))));
  // Work that finished on the spot has made room for more.
  await dispatch();
}

export async function download(path: string) {
  const { data, error } = await adminClient().storage.from(CREATIONS).download(path);
  if (error) throw new Error(`Storage: ${error.message}`);
  return new Uint8Array(await data.arrayBuffer());
}

/** The bytes of someone's own finished files, by id. */
export async function filesOf(userId: string, ids: string[]) {
  const wanted = [...new Set(ids)];
  const rows = (
    await Promise.all(
      Array.from({ length: Math.ceil(wanted.length / 100) }, async (_, i) =>
        must(await adminClient().from("creations").select("id, storage_path").eq("user_id", userId).eq("status", "ready").not("storage_path", "is", null).in("id", wanted.slice(i * 100, i * 100 + 100))),
      ),
    )
  ).flat() as { id: string; storage_path: string }[];
  if (rows.length < wanted.length) throw new ApiError(404, "One of the files used here has been deleted.");
  const files = new Map<string, Uint8Array>();
  // A few at a time, so a long project doesn't open a hundred downloads at once.
  for (let i = 0; i < rows.length; i += 8) await Promise.all(rows.slice(i, i + 8).map(async (r) => files.set(r.id, await download(r.storage_path))));
  return files;
}

async function runLocal(row: JobRow, job: LocalJob): Promise<MediaResult> {
  if (job.do === "film") {
    const { runFilmStep } = await import("./films");
    return { state: "done", output: { bytes: await runFilmStep(row.film_id!, row.part!, job.step) } };
  }
  if (job.do === "render") {
    const files = await filesOf(row.user_id, [...job.timeline.clips, ...job.timeline.audio].map((x) => x.id));
    return { state: "done", output: { bytes: await render(job.timeline, files) } };
  }
  if (job.do === "mix") return { state: "done", output: { bytes: await mixSound(job.audio, await filesOf(row.user_id, job.audio.map((x) => x.id))) } };
  const [bytes] = (await filesOf(row.user_id, [job.id])).values();
  return { state: "done", output: { bytes: job.do === "sound" ? await editSound(bytes, job.edit) : await reshape(bytes, job) } };
}

/** Does, or sends off, a job that take_jobs has just handed out. */
async function runJob(id: string) {
  const row = must(await adminClient().from("creations").select(JOB_COLUMNS).eq("id", id)) as unknown as JobRow[];
  const job = row[0]?.job;
  if (!job) return;
  try {
    if (job.local) return await settle(row[0], await runLocal(row[0], job.local));
    if (!job.request || row[0].provider === "nova") throw new Error("Job has nothing to do");
    const inputs = await Promise.all(
      job.request.inputs.map(async ({ role, path, mime }) => {
        const [bytes, link] = await Promise.all([download(path), adminClient().storage.from(CREATIONS).createSignedUrl(path, 3600)]);
        // Lip sync takes its recording from the prepared shot itself, so the two always match.
        if (role === "audio" && job.request!.task === "lipsync") return { role, mime: "audio/wav", bytes: await soundOf(bytes) };
        return { role, mime, bytes, url: link.data?.signedUrl };
      }),
    );
    await settle(row[0], await MEDIA_PROVIDERS[row[0].provider].adapter.start({ ...job.request, inputs }));
  } catch (error) {
    await fail(row[0], error instanceof ApiError ? error.message : row[0].provider === "nova" ? "This couldn't be put together. Try again." : explainMediaError(error, labelOf(row[0].provider)), error);
  } finally {
    const masks = job.request?.inputs.filter((i) => i.role === "mask").map((i) => i.path) ?? [];
    if (masks.length) await adminClient().storage.from(CREATIONS).remove(masks);
  }
}

/** Asks the provider how a running job is doing, and stores the result once it's done. */
export async function advanceJob(id: string) {
  const row = await lock(id, "running", 120);
  if (!row) return;
  if (Date.now() - Date.parse(row.started_at ?? row.created_at) > GIVE_UP_MS) {
    return fail(row, "This took too long, so it was stopped. It hasn't been counted.", new Error("Job timed out"));
  }
  const poll = row.provider === "nova" ? undefined : MEDIA_PROVIDERS[row.provider].adapter.poll;
  // The process that was waiting for the answer has gone, and there's nothing to ask.
  if (!row.job?.provider || !poll) return fail(row, "This was interrupted. It hasn't been counted, so try again.", new Error("Job was interrupted"));
  try {
    await settle(row, await poll(row.job.provider));
  } catch (error) {
    // One failed check says nothing about the job. Several in a row do.
    const strikes = (row.job.strikes ?? 0) + 1;
    if (strikes >= 5) return fail(row, explainMediaError(error, labelOf(row.provider)), error);
    await adminClient().from("creations").update({ job: { ...row.job, strikes }, locked_until: new Date(Date.now() + 5000).toISOString() }).eq("id", id);
  }
}

async function settle(row: JobRow, result: MediaResult) {
  if (result.state === "failed") return fail(row, result.message);
  const db = adminClient();
  if (result.state === "running") {
    must(
      await db
        .from("creations")
        .update({ job: { request: row.job?.request, provider: result.job }, progress: result.progress ?? null, locked_until: null, updated_at: new Date().toISOString() })
        .eq("id", row.id)
        .select("id"),
    );
    return;
  }
  // Free the lock's worst case first: a slow download shouldn't let someone else start the same work.
  must(await db.from("creations").update({ locked_until: new Date(Date.now() + 330_000).toISOString() }).eq("id", row.id).select("id"));
  const stored = await store(row, result.output);
  if (!stored) return fail(row, "The provider sent back a file we couldn't read. Try again.", new Error("Unreadable output"));
  const { data } = await db
    .from("creations")
    .update({ ...stored, status: "ready", progress: null, job: null, locked_until: null, updated_at: new Date().toISOString() })
    .eq("id", row.id)
    .select("id")
    .maybeSingle();
  // Deleted while it was being made.
  if (!data && stored.storage_path) await db.storage.from(CREATIONS).remove([stored.storage_path]);
  if (row.charge_id) {
    const { data: charge } = await db.from("credit_charges").select("amount").eq("id", row.charge_id).maybeSingle();
    if (charge) await settleCharge(row.charge_id, charge.amount);
  }
  await recordMedia(row, "complete", result.costUsd);
  await tellFilm(row);
}

async function store(row: JobRow, output: MediaOutput) {
  if (output.text !== undefined) return { content: { text: output.text, words: output.words ?? [] }, storage_path: undefined };
  let bytes = output.bytes;
  if (!bytes) {
    const response = await fetch(output.url!, { signal: AbortSignal.timeout(240_000) });
    if (!response.ok) throw new Error(`Downloading the result failed with ${response.status}`);
    if (Number(response.headers.get("content-length") ?? 0) > MAX_OUTPUT_BYTES) throw new Error("The result is too large to store");
    bytes = new Uint8Array(await response.arrayBuffer());
  }
  let type = sniffMedia(bytes, row.kind === "audio" || row.kind === "music" ? "audio/" : "");
  if (!type) return null;
  // Voices are moved up or down, and given their effect, once they're made.
  const { pitch = 0, effect = "" } = row.params as { pitch?: number; effect?: string };
  if (row.tool === "speech" && (pitch || effect)) {
    bytes = await editSound(bytes, { pitch, effect });
    type = { kind: "audio", mime: "audio/mpeg" };
  }
  const path = `${row.user_id}/${row.id}.${extensionOf(type.mime)}`;
  const { error } = await adminClient().storage.from(CREATIONS).upload(path, new Blob([bytes as BlobPart], { type: type.mime }), { upsert: true });
  if (error) throw new Error(`Storage: ${error.message}`);
  // Sizes and lengths are measured from the file, never taken from what was asked for.
  const real = type.kind === "image" ? { ...imageSize(bytes), duration: null } : await measure(bytes).catch(() => null);
  return { storage_path: path, mime: type.mime, bytes: bytes.length, width: real?.width ?? null, height: real?.height ?? null, duration: real?.duration ?? null };
}

async function fail(row: JobRow, message: string, error?: unknown) {
  const { data } = await adminClient()
    .from("creations")
    .update({ status: "failed", error: message, progress: null, job: null, locked_until: null, updated_at: new Date().toISOString() })
    .eq("id", row.id)
    .in("status", ["queued", "running"])
    .select("id")
    .maybeSingle();
  if (!data) return;
  if (row.charge_id) await settleCharge(row.charge_id, 0);
  await recordMedia(row, "error");
  if (error) await logError(`media:${row.provider}`, error, { userId: row.user_id, detail: { model: row.model_id, tool: row.tool, creation: row.id } });
  await tellFilm(row);
}

async function settleCharge(id: string, amount: number) {
  const { error } = await adminClient().rpc("settle_credits", { p_charge: id, p_amount: amount });
  if (error) await logError("credits", new Error(error.message));
}

/** A finished piece may be what the rest of its film was waiting for. */
async function tellFilm(row: JobRow) {
  if (!row.film_id) return;
  const { advanceFilm } = await import("./films");
  await advanceFilm(row.film_id).catch((e) => logError("films", e, { userId: row.user_id }));
}

async function recordMedia(row: JobRow, status: "complete" | "error", reported?: number) {
  if (row.provider === "nova") return;
  let cost = reported;
  if (cost === undefined && status === "complete") {
    const model = (await getMediaModels()).find((m) => m.id === row.model_id);
    const seconds = Number(row.params.duration) || 0;
    const units = model?.unit === "second" ? seconds : model?.unit === "minute" ? seconds / 60 : model?.unit === "1k_characters" ? row.prompt.length / 1000 : 1;
    cost = (model?.price_usd ?? 0) * units;
  }
  const { error } = await adminClient().from("usage_events").insert({
    user_id: row.user_id, provider: row.provider, model_id: row.model_id, kind: row.kind, cost_usd: cost ?? 0, status,
    latency_ms: Date.now() - Date.parse(row.created_at),
  });
  if (error) await logError("usage", new Error(error.message));
}

/** Moves along jobs and films nobody is watching any more. */
export async function sweepJobs() {
  const jobs = must(
    await adminClient().from("creations").select("id").eq("status", "running").lt("updated_at", new Date(Date.now() - 20_000).toISOString()).order("updated_at").limit(40),
  );
  await Promise.all(jobs.map((j) => advanceJob(j.id).catch((e) => logError("jobs", e))));
  const { sweepFilms } = await import("./films");
  const films = await sweepFilms();
  await dispatch();
  return jobs.length + films;
}

export interface NewJob {
  model: MediaModel;
  task: MediaTask;
  request: StoredRequest;
  title: string;
  params: Record<string, unknown>;
  credits: number;
  count?: number;
  filmId?: string;
  part?: string;
}

/** Holds the credits and puts a generation in the queue. Nothing reaches a provider before this has succeeded. */
export async function enqueue(profile: Pick<Profile, "id" | "role">, plan: PlanStatus, job: NewJob): Promise<Creation[]> {
  const db = adminClient();
  const count = job.count ?? 1;
  const [hold] = must(
    await db.rpc("hold_credits", { p_user: profile.id, p_kind: job.model.kind, p_amount: job.credits, p_count: count, p_unlimited: profile.role === "admin", p_reply: false }),
  ) as { outcome: string; ids: string[] }[];
  if (hold.outcome !== "ok") {
    const left = Math.max(0, (plan.limit ?? 0) - plan.used);
    throw new ApiError(
      402,
      left > 0 ? `This needs ${job.credits * count} credits and you have ${left}. Try a shorter or lighter option, or choose a bigger plan.` : `You've used your ${plan.plan_name} credits. They refill on ${fullDate(plan.period_end)}, or you can choose a bigger plan.`,
      "credits",
    );
  }
  const { data, error } = await db
    .from("creations")
    .insert(
      hold.ids.map((charge) => ({
        user_id: profile.id, kind: job.model.kind, tool: job.task, status: "queued", title: job.title.replace(/\s+/g, " ").slice(0, 80), prompt: job.request.prompt.slice(0, 10_000),
        provider: job.model.provider, model_id: job.model.id, model_name: job.model.name, job: { request: job.request }, charge_id: charge, params: { ...job.params, credits: job.credits },
        film_id: job.filmId ?? null, part: job.part ?? null, priority: plan.priority, max_parallel: plan.max_parallel,
      })),
    )
    .select(CREATION_COLUMNS);
  if (error) {
    await Promise.all(hold.ids.map((id) => settleCharge(id, 0)));
    throw new Error(`Database: ${error.message}`);
  }
  return data as unknown as Creation[];
}

/** Deletes creations and their files, and gives back the credits of any that hadn't started. */
export async function removeCreations(ids: string[]) {
  const db = adminClient();
  for (let i = 0; i < ids.length; i += 100) {
    const gone = must(await db.from("creations").delete().in("id", ids.slice(i, i + 100)).select("status, charge_id, storage_path")) as { status: string; charge_id: string | null; storage_path: string | null }[];
    await Promise.all(gone.map((g) => (g.status === "queued" && g.charge_id ? settleCharge(g.charge_id, 0) : null)));
    const files = gone.flatMap((g) => (g.storage_path ? [g.storage_path] : []));
    if (files.length) await db.storage.from(CREATIONS).remove(files);
  }
}

/** Queues work this server does itself. */
export async function enqueueLocal(profile: Pick<Profile, "id">, plan: PlanStatus, job: { local: LocalJob; kind: "audio" | "video"; tool: string; title: string; params?: Record<string, unknown>; filmId?: string; part?: string }) {
  const [row] = must(
    await adminClient()
      .from("creations")
      .insert({
        user_id: profile.id, kind: job.kind, tool: job.tool, status: "queued", title: job.title.slice(0, 80), provider: "nova", model_name: null, job: { local: job.local }, params: job.params ?? {},
        film_id: job.filmId ?? null, part: job.part ?? null, priority: plan.priority, max_parallel: plan.max_parallel,
      })
      .select(CREATION_COLUMNS),
  );
  return row as unknown as Creation;
}

export function explainMediaError(error: unknown, provider: string): string {
  const e = error as { status?: number; statusCode?: number; body?: unknown; message?: string };
  const status = e?.status ?? e?.statusCode;
  const text = `${e?.message ?? ""} ${JSON.stringify(e?.body ?? "")}`;
  if (/moderation|safety|content_policy|nsfw/i.test(text)) return `${provider}'s safety check declined this. Try a different description or image.`;
  if (status === 401 || status === 403) return `${provider} rejected this site's API key. The administrator needs to check it.`;
  if (status === 402 || /insufficient|exhausted balance|quota|credit/i.test(text)) return `This site's ${provider} account is out of credit. The administrator needs to top it up.`;
  if (status === 404) return "This model isn't available from the provider any more. Pick a different one.";
  if (status === 429) return `${provider} is busy. Wait a moment and try again.`;
  if (status === 400 || status === 422) return "The provider couldn't use these settings. Change the description, files or options, or pick another model.";
  return `${provider} is having trouble right now. Try again, or pick another model.`;
}
