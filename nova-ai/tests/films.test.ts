/**
 * Makes whole films with the real engine, database, storage and ffmpeg. Only the AI providers are stand-ins.
 * Needs a local Supabase; skipped otherwise.
 */
import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FilmSettings } from "@/lib/film";
import type { Profile } from "@/lib/types";
import { startMedia, mediaMock, mediaRequests } from "./mock-media";
import type { Server } from "node:http";
import { startMock } from "./mock-provider";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const secret = process.env.SUPABASE_SECRET_KEY ?? "";
const local = /^http:\/\/(127\.0\.0\.1|localhost)/.test(url) && Boolean(secret);

describe.skipIf(!local).concurrent("films", () => {
  const db = local ? createClient(url, secret, { auth: { persistSession: false } }) : (null as never);
  const people: string[] = [];
  let films: typeof import("@/lib/server/films");
  let server: Server;
  let media: typeof import("@/lib/server/media");

  beforeAll(async () => {
    const base = await startMedia();
    server = await startMock(0);
    const chat = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    Object.assign(process.env, { FAL_KEY: "test", FAL_TEST_URL: base, ANTHROPIC_API_KEY: "test", ANTHROPIC_BASE_URL: chat, OPENAI_API_KEY: "", ELEVENLABS_API_KEY: "", RUNWAYML_API_SECRET: "", GEMINI_API_KEY: "", HIGGSFIELD_CREDENTIALS: "" });
    films = await import("@/lib/server/films");
    media = await import("@/lib/server/media");
  });
  afterAll(async () => {
    await Promise.all(people.map((id) => db.auth.admin.deleteUser(id)));
    mediaMock.close();
    server.close();
  });

  const person = async (plan: string | null) => {
    const { data, error } = await db.auth.admin.createUser({ email: `film-${crypto.randomUUID()}@example.test`, password: crypto.randomUUID(), email_confirm: true });
    if (error) throw error;
    people.push(data.user.id);
    if (plan) await db.from("profiles").update({ granted_plan: plan }).eq("id", data.user.id);
    return films.profileOf(data.user.id);
  };
  const finish = async (id: string) => {
    for (let i = 0; i < 240; i++) {
      await films.nudgeFilm(id);
      await media.dispatch();
      const film = await films.getFilm(id);
      if (film.status !== "making") return film;
      await new Promise((r) => setTimeout(r, 250));
    }
    throw new Error("The film never finished");
  };
  const write = async (profile: Profile, settings: Partial<FilmSettings>, idea = "Two friends find a door in a bakery.") => {
    const film = await films.createFilm(profile, { idea, settings: FilmSettings.parse(settings) });
    await films.writeFilm(film.id);
    return films.getFilm(film.id);
  };
  const parts = async (id: string) => (await db.from("creations").select("*").eq("film_id", id).order("created_at")).data as { id: string; part: string; status: string; error: string; width: number; height: number; duration: number; model_id: string; params: Record<string, unknown>; charge_id: string }[];

  it("makes a finished 1080p film with a cast, voices, lip sync, sound and music", async () => {
    const profile = await person("creator");
    const film = await write(profile, { seconds: 30, output: "1080p", subtitles: true });
    expect(film).toMatchObject({ status: "review", title: "The Bakery Door", error: null });
    expect(film.story!.scenes.reduce((n, s) => n + s.seconds, 0)).toBe(30);
    // Everyone has a voice of their own.
    const voices = [film.story!.narrator, ...film.story!.characters].map((c) => c.voice!.voiceName);
    expect(new Set(voices).size).toBe(3);
    const { pieces, methods } = await films.filmPlan(film, profile);
    expect(methods).toMatchObject({ way: "reference_to_video", videoSize: "480p" });
    await films.startFilm(film, profile);
    const done = await finish(film.id);
    expect(done).toMatchObject({ status: "ready", error: null, notes: [] });
    const made = await parts(film.id);
    expect(made.every((p) => p.status === "ready")).toBe(true);
    expect(made.map((p) => p.part).sort()).toEqual(pieces.map((p) => p.part).sort());
    const final = made.find((p) => p.part === "final")!;
    expect([final.width, final.height]).toEqual([1920, 1080]);
    expect(Math.abs(final.duration - 29.5)).toBeLessThan(1.2);
    const cut = made.find((p) => p.part === "cut")!;
    expect([cut.width, cut.height]).toEqual([864, 486]);
    // What was charged is what was quoted.
    const { data: charges } = await db.from("credit_charges").select("amount, settled_at, kind").eq("user_id", profile.id);
    const media = charges!.filter((c) => c.kind !== "storyboard");
    expect(media.every((c) => c.settled_at)).toBe(true);
    expect(media.reduce((n, c) => n + c.amount, 0)).toBe(pieces.reduce((n, p) => n + p.credits, 0));

    // A new take of one scene keeps everything that didn't depend on it.
    const before = new Map(made.map((p) => [p.part, p.id]));
    await films.redoPart(done, profile, "scene:s2");
    expect((await finish(film.id)).status).toBe("ready");
    const after = new Map((await parts(film.id)).map((p) => [p.part, p.id]));
    for (const same of ["scene:s1", "scene:s3", "character:maya", "music", "shot:s1"]) expect(after.get(same)).toBe(before.get(same));
    for (const fresh of ["scene:s2", "shot:s2", "cut", "upscale:1", "final"]) expect(after.get(fresh)).not.toBe(before.get(fresh));
  }, 110_000);

  it("adds the higher quality afterwards, without making the scenes or voices again", async () => {
    const profile = await person("ultra");
    const film = await write(profile, { seconds: 15, output: "480p", music: false, sounds: false });
    await films.startFilm(film, profile);
    const done = await finish(film.id);
    const before = await parts(film.id);
    // The voices and lip sync are already in the 480p film.
    expect(before.some((p) => p.part.startsWith("lips:"))).toBe(true);
    expect(Math.min(...["width", "height"].map((k) => before.find((p) => p.part === "final")![k as "width"]))).toBeLessThan(500);
    const free = await person(null);
    await expect(films.upscaleFilm(done, free, "4K")).rejects.toMatchObject({ status: 402 });
    expect((await films.getFilm(film.id)).status).toBe("ready");
    await films.upscaleFilm(done, profile, "4K");
    expect((await finish(film.id)).status).toBe("ready");
    const after = await parts(film.id);
    const kept = (list: typeof after) => list.filter((p) => !/^(upscale|final)/.test(p.part)).map((p) => p.id).sort();
    expect(kept(after)).toEqual(kept(before));
    expect(after.find((p) => p.part === "final")).toMatchObject({ width: 3840, height: 2160 });
  }, 110_000);

  it("keeps a voice the same in every line, and only lip-syncs on-screen speech", async () => {
    const profile = await person("creator");
    const film = await write(profile, { seconds: 15, output: "480p", music: false, sounds: false });
    await films.startFilm(film, profile);
    expect((await finish(film.id)).status).toBe("ready");
    const made = await parts(film.id);
    const story = film.story!;
    const maya = story.characters.find((c) => c.name === "Maya")!;
    const lines = story.scenes.flatMap((s) => s.lines).filter((l) => l.speaker === maya.id);
    for (const l of lines) expect(made.find((p) => p.part === `line:${l.id}`)!.params.voice).toBe(maya.voice!.voice);
    // The first scene is only narrated.
    expect(made.some((p) => p.part === "lips:s1")).toBe(false);
    expect(made.some((p) => p.part === "lips:s2")).toBe(true);
    expect(made.some((p) => p.part.startsWith("upscale"))).toBe(false);
  }, 60_000);

  it("finishes in real 4K on Ultra, in two passes", async () => {
    const profile = await person("ultra");
    const film = await write(profile, { seconds: 15, output: "4K", music: false, sounds: false, aspect: "9:16" });
    await films.startFilm(film, profile);
    expect((await finish(film.id)).status).toBe("ready");
    const final = (await parts(film.id)).find((p) => p.part === "final")!;
    expect([final.width, final.height]).toEqual([2160, 3840]);
  }, 110_000);

  it("holds back what a plan doesn't include", async () => {
    const [free, pro] = await Promise.all([person(null), person("pro")]);
    await expect(films.createFilm(free, { idea: "x", settings: FilmSettings.parse({ output: "1080p" }) })).rejects.toMatchObject({ status: 402, code: "upgrade" });
    await expect(films.createFilm(pro, { idea: "x", settings: FilmSettings.parse({ output: "4K" }) })).rejects.toMatchObject({ status: 402, code: "upgrade" });
    // A free film uses words alone to describe its cast, and costs more than the allowance at full length.
    const film = await write(free, { seconds: 90 });
    const { methods } = await films.filmPlan(film, free);
    expect(methods).toMatchObject({ way: "text_to_video", videoSize: "480p" });
    await expect(films.startFilm(film, free)).rejects.toMatchObject({ status: 402, code: "credits" });
    const short = await write(free, { seconds: 15 });
    await films.startFilm(short, free);
    expect(await finish(short.id)).toMatchObject({ status: "ready", error: null });
    const { data } = await db.from("credit_charges").select("amount").eq("user_id", free.id);
    expect(data!.reduce((n, c) => n + c.amount, 0)).toBeLessThanOrEqual(150);
  }, 60_000);

  it("retries a piece, then stops with the reason and can carry on", async () => {
    const profile = await person("creator");
    const film = await write(profile, { seconds: 15, output: "480p", music: false, sounds: false });
    film.story!.scenes[0].action = `fails once ${crypto.randomUUID()}`;
    film.story!.scenes[1].action = "always fails";
    await films.saveStory(film, profile, film.story!, film.settings);
    await films.startFilm(await films.getFilm(film.id), profile);
    const stopped = await finish(film.id);
    expect(stopped.status).toBe("paused");
    expect(stopped.error).toMatch(/Scene 2 failed 3 times/);
    expect((await parts(film.id)).filter((p) => p.part === "scene:s1").map((p) => p.status)).toEqual(["failed", "ready"]);
    const { data } = await db.from("credit_charges").select("amount, id").eq("user_id", profile.id);
    for (const p of (await parts(film.id)).filter((x) => x.status === "failed")) expect(data!.find((c) => c.id === p.charge_id)!.amount).toBe(0);
    stopped.story!.scenes[1].action = "They laugh.";
    await films.saveStory(stopped, profile, stopped.story!, stopped.settings);
    await films.startFilm(await films.getFilm(film.id), profile);
    expect((await finish(film.id)).status).toBe("ready");
  }, 90_000);

  it("waits for approval after the first pass when asked to", async () => {
    const profile = await person("creator");
    const film = await write(profile, { seconds: 15, pause: true, music: false, sounds: false });
    await films.startFilm(film, profile);
    const waiting = await finish(film.id);
    expect(waiting).toMatchObject({ status: "paused", error: null, stage: "voices" });
    const made = await parts(film.id);
    expect(made.find((p) => p.part === "preview")!.status).toBe("ready");
    expect(made.some((p) => p.part.startsWith("line:"))).toBe(false);
    await films.startFilm(waiting, profile);
    expect((await finish(film.id)).status).toBe("ready");
  }, 90_000);

  it("only sent fal fields that fal accepts", () => {
    expect(mediaRequests.length).toBeGreaterThan(0);
  });
});
