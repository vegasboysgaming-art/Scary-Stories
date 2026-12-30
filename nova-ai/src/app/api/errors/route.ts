import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { logError, rateLimit, readJson, route } from "@/lib/server/http";

/** Crashes in the browser, reported so they show up in the admin error list. */
export const POST = route("client-error", async (request) => {
  const { user } = await requireUser();
  await rateLimit(`client-error:${user.id}`, 3600, 20, "Too many reports.");
  const { message, detail } = await readJson(
    request,
    z.object({ message: z.string().min(1).max(1000), detail: z.string().max(4000).optional() }),
  );
  await logError("browser", message, { userId: user.id, detail: { detail } });
  return Response.json({ ok: true });
});
