import { after } from "next/server";
import { z } from "zod";
import { FilmSettings, filmTimeline, heightOf, NARRATOR, Story } from "@/lib/film";
import { adminClient } from "@/lib/supabase/admin";
import { qualityName } from "@/lib/timeline";
import { requireUser } from "@/lib/server/auth";
import { checkLimits } from "@/lib/server/chat";
import { advanceFilm, checkFilm, discard, filmView, getFilm, nudgeFilm, redoPart, saveStory, startFilm, upscaleFilm, writeFilm } from "@/lib/server/films";
import { ApiError, logError, must, rateLimit, readJson, route } from "@/lib/server/http";
import { CREATION_COLUMNS, CREATIONS, dispatch, removeCreations } from "@/lib/server/media";
import { getSettings } from "@/lib/server/settings";
import type { Creation } from "@/lib/types";

export const maxDuration = 300;
type Id = { id: string };

/** The film and its pieces. While it's being made, looking at it also moves it along. */
export const GET = route<Id>("films", async (_request, { params }) => {
  const { user, profile } = await requireUser();
  const film = await getFilm(z.uuid().parse((await params).id), user.id);
  const quiet = Date.now() - Date.parse(film.updated_at);
  if (film.status === "making") after(() => nudgeFilm(film.id).then(dispatch).catch((e) => logError("films", e, { userId: user.id })));
  // The server that was writing it has gone.
  else if (film.status === "writing" && quiet > 60_000) after(() => writeFilm(film.id));
  return Response.json(await filmView(film, profile), { headers: { "Cache-Control": "no-store" } });
});

const Patch = z.object({ story: Story, settings: FilmSettings });

export const PATCH = route<Id>("films", async (request, { params }) => {
  const { user, profile } = await requireUser();
  const { story, settings } = await readJson(request, Patch);
  const film = await getFilm(z.uuid().parse((await params).id), user.id);
  if (film.status === "writing" && !film.error) throw new ApiError(409, "The story is still being written.");
  return Response.json(await filmView(await saveStory(film, profile, story, settings), profile));
});

const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start") }),
  z.object({ action: z.literal("pause") }),
  /** Finishes a film that has already been made in a bigger size. Only the upscaling is new. */
  z.object({ action: z.literal("upscale"), output: FilmSettings.shape.output }),
  z.object({ action: z.literal("rewrite") }),
  z.object({ action: z.literal("redo"), part: z.string().max(80) }),
  /** Copies the assembled film into the editor, with every voice and sound on its own track. */
  z.object({ action: z.literal("edit") }),
  /** Keeps the cast for the next episode. */
  z.object({ action: z.literal("keep_cast"), seriesId: z.uuid() }),
]);

export const POST = route<Id>("films", async (request, { params }) => {
  const { user, profile } = await requireUser();
  const input = await readJson(request, Action);
  const id = z.uuid().parse((await params).id);
  await rateLimit(`film:${user.id}`, 60, 30, "Wait a moment and try again.");
  const film = await getFilm(id, user.id);
  const db = adminClient();
  if (input.action === "pause") {
    must(await db.from("films").update({ status: "paused", error: null }).eq("id", id).eq("status", "making").select("id"));
  } else if (input.action === "start" || input.action === "redo" || input.action === "upscale") {
    await checkLimits(profile, await getSettings());
    if (film.status === "writing") throw new ApiError(409, "The story is still being written.");
    if (!film.story) {
      must(await db.from("films").update({ status: "writing", stage: "story", error: null, locked_until: null }).eq("id", id).select("id"));
      after(() => writeFilm(id));
    } else {
      if (input.action !== "upscale") await checkFilm(film, film.story);
      if (input.action === "redo") await redoPart(film, profile, input.part);
      else if (input.action === "upscale") await upscaleFilm(film, profile, input.output);
      else await startFilm(film, profile);
      after(() => advanceFilm(id).catch((e) => logError("films", e, { userId: user.id })));
    }
  } else if (input.action === "rewrite") {
    if (film.status === "making" || film.status === "writing") throw new ApiError(409, "Pause the film first.");
    const parts = must(await db.from("creations").select("part").eq("film_id", id).not("part", "is", null)) as { part: string }[];
    await discard(film, parts.map((p) => p.part));
    must(await db.from("films").update({ status: "writing", stage: "story", story: null, error: null, attempts: {}, notes: [], locked_until: null }).eq("id", id).select("id"));
    after(() => writeFilm(id));
  } else if (input.action === "edit") {
    const rows = must(await db.from("creations").select(CREATION_COLUMNS).eq("film_id", id).eq("status", "ready").not("part", "is", null)) as unknown as Creation[];
    const made = Object.fromEntries(rows.map((r) => [r.part, r]));
    if (!film.story || !made.cut) throw new ApiError(409, "The film needs to be assembled first.");
    const height = Number(qualityName(made.cut.width!, made.cut.height!).replace(/\D/g, "")) || heightOf("480p");
    const timeline = filmTimeline(film.story, film.settings, ([480, 720, 1080].includes(height) ? height : 480) as 480, made);
    const [edit] = must(
      await db.from("creations").insert({ user_id: user.id, kind: "edit", tool: "write", title: film.title, content: { timeline } }).select("id"),
    );
    return Response.json({ editId: edit.id });
  } else {
    must(await db.from("series").select("id").eq("id", input.seriesId).eq("user_id", user.id).single());
    const looks = must(await db.from("creations").select("id, part").eq("film_id", id).like("part", "character:%").eq("status", "ready")) as { id: string; part: string }[];
    const story = film.story;
    if (!story) throw new ApiError(409, "This film hasn't been written yet.");
    const people = [
      ...story.characters.map((c) => ({ key: c.id, name: c.name, narrator: false, voice: c.voice, savedId: c.savedId, appearance: c.appearance, look: c.lookId ?? looks.find((l) => l.part === `character:${c.id}`)?.id ?? null })),
      { key: NARRATOR, name: "Narrator", narrator: true, voice: story.narrator.voice, savedId: story.narrator.savedId, appearance: "", look: null },
    ];
    for (const p of people) {
      if (!p.voice) continue;
      // The picture has to outlive this film, so the character gets its own copy.
      const look = p.look && p.savedId === undefined ? await copyLook(user.id, p.look, p.name) : p.look;
      const row = {
        user_id: user.id, series_id: input.seriesId, name: p.name, narrator: p.narrator, model_id: p.voice.model, voice: p.voice.voice, voice_name: p.voice.voiceName, directions: p.voice.directions.slice(0, 600),
        emotion: p.voice.emotion, speed: p.voice.speed, pitch: p.voice.pitch, effect: p.voice.effect, pronunciations: p.voice.pronunciations, appearance: p.appearance, look_id: look,
      };
      if (p.savedId) must(await db.from("characters").update(row).eq("id", p.savedId).eq("user_id", user.id).select("id"));
      else {
        const [made] = must(await db.from("characters").insert(row).select("id"));
        if (p.narrator) story.narrator.savedId = made.id;
        else Object.assign(story.characters.find((c) => c.id === p.key)!, { savedId: made.id });
      }
    }
    must(await db.from("films").update({ story, series_id: input.seriesId }).eq("id", id).select("id"));
  }
  return Response.json(await filmView(await getFilm(id, user.id), profile));
});

async function copyLook(userId: string, id: string, name: string) {
  const db = adminClient();
  const [from] = must(await db.from("creations").select("storage_path, mime, bytes, width, height").eq("id", id).eq("user_id", userId)) as { storage_path: string; mime: string }[];
  if (!from) return null;
  const copy = crypto.randomUUID();
  const path = `${userId}/${copy}.${from.storage_path.split(".").pop()}`;
  const { error } = await db.storage.from(CREATIONS).copy(from.storage_path, path);
  if (error) throw new Error(`Storage: ${error.message}`);
  must(await db.from("creations").insert({ ...from, id: copy, user_id: userId, kind: "image", tool: "character", title: name, storage_path: path }).select("id"));
  return copy;
}

/** Removes a film and its pieces. The finished film stays in the library unless it's deleted there. */
export const DELETE = route<Id>("films", async (_request, { params }) => {
  const { user } = await requireUser();
  const film = await getFilm(z.uuid().parse((await params).id), user.id);
  const db = adminClient();
  must(await db.from("creations").update({ film_id: null, part: null }).eq("film_id", film.id).eq("part", "final").eq("status", "ready").select("id"));
  must(await db.from("films").update({ status: "paused" }).eq("id", film.id).select("id"));
  const pieces = must(await db.from("creations").select("id").eq("film_id", film.id)) as { id: string }[];
  await removeCreations(pieces.map((p) => p.id));
  must(await db.from("films").delete().eq("id", film.id).select("id"));
  return Response.json({ ok: true });
});
