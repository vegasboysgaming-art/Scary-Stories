import { after } from "next/server";
import { z } from "zod";
import { FilmSettings } from "@/lib/film";
import { adminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/server/auth";
import { checkLimits } from "@/lib/server/chat";
import { createFilm, filmOffer, filmView, writeFilm } from "@/lib/server/films";
import { must, rateLimit, readJson, route } from "@/lib/server/http";
import { checkContent } from "@/lib/server/safety";
import { requireTool } from "@/lib/server/settings";

export const maxDuration = 300;

/** The person's films, newest first. */
export const GET = route("films", async () => {
  const { user } = await requireUser();
  const films = must(await adminClient().from("films").select("id, title, status, stage, settings, series_id, created_at, updated_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(60)) as { id: string }[];
  const covers = films.length
    ? (must(await adminClient().from("creations").select("id, film_id, part").in("film_id", films.map((f) => f.id)).in("part", ["scene:s1", "final"]).eq("status", "ready")) as { id: string; film_id: string; part: string }[])
    : [];
  return Response.json({ films: films.map((f) => ({ ...f, cover: (covers.find((c) => c.film_id === f.id && c.part === "final") ?? covers.find((c) => c.film_id === f.id))?.id ?? null })) });
});

const Create = z.object({
  idea: z.string().trim().min(3, "Describe the story first.").max(20_000),
  settings: FilmSettings,
  seriesId: z.uuid().nullish(),
  /** Only work out what it would cost and could look like. */
  estimate: z.boolean().default(false),
});

export const POST = route("films", async (request) => {
  const { user, profile } = await requireUser();
  const input = await readJson(request, Create.extend({ idea: z.string().trim().max(20_000) }));
  const settings = await requireTool("video");
  if (input.estimate) return Response.json({ offer: await filmOffer(profile, input.settings) });
  Create.shape.idea.parse(input.idea);
  await rateLimit(`films:${user.id}`, 3600, 20, "You've started a lot of films this hour. Try again later.");
  await checkLimits(profile, settings);
  await checkContent(user.id, "a film", [input.idea]);
  const film = await createFilm(profile, input);
  after(() => writeFilm(film.id));
  return Response.json(await filmView(film, profile));
});
