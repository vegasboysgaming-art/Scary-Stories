/**
 * Attacks the database directly, the way someone with the public key and their own
 * account could. Needs a local Supabase (`npx supabase start`); skipped otherwise.
 */
import { existsSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const secret = process.env.SUPABASE_SECRET_KEY ?? "";
// Creates and deletes accounts, so never run it against a hosted project.
const local = /^http:\/\/(127\.0\.0\.1|localhost)/.test(url) && Boolean(secret);

const options = { auth: { persistSession: false, autoRefreshToken: false } };

describe.skipIf(!local)("database security", () => {
  const admin = local ? createClient(url, secret, options) : (null as unknown as SupabaseClient);
  const anon = local ? createClient(url, publicKey, options) : (null as unknown as SupabaseClient);
  let alice: SupabaseClient, bob: SupabaseClient;
  let aliceId: string, bobId: string;
  let chat: string, message: string, memory: string;

  const person = async (name: string) => {
    const email = `${name}-${crypto.randomUUID()}@example.test`;
    const password = crypto.randomUUID();
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw error;
    const client = createClient(url, publicKey, options);
    const signIn = await client.auth.signInWithPassword({ email, password });
    if (signIn.error) throw signIn.error;
    return { client, id: data.user.id };
  };

  beforeAll(async () => {
    const [a, b] = await Promise.all([person("alice"), person("bob")]);
    [alice, aliceId, bob, bobId] = [a.client, a.id, b.client, b.id];
    [chat, message, memory] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
    const ok = async (q: PromiseLike<{ error: unknown }>) => expect((await q).error).toBeNull();
    await ok(alice.from("conversations").insert({ id: chat, user_id: aliceId, title: "Private marmalade plans" }));
    await ok(alice.from("messages").insert({ id: message, conversation_id: chat, user_id: aliceId, role: "user", content: "secret marmalade" }));
    await ok(alice.from("memories").insert({ id: memory, user_id: aliceId, content: "Alice loves marmalade" }));
    await ok(alice.storage.from("attachments").upload(`${aliceId}/file-1`, new Blob(["hi"], { type: "text/plain" })));
  });
  afterAll(async () => {
    await admin.storage.from("attachments").remove([`${aliceId}/file-1`]);
    await Promise.all([aliceId, bobId].map((id) => admin.auth.admin.deleteUser(id)));
  });

  it("lets people use their own data", async () => {
    expect((await alice.from("memories").select("content")).data).toEqual([{ content: "Alice loves marmalade" }]);
    expect((await alice.rpc("search_conversations", { p_query: "marmalade" })).data).toHaveLength(1);
    expect((await alice.rpc("match_memories", { p_query: "marmalade" })).data).toHaveLength(1);
  });

  it.each(["conversations", "messages", "memories", "attachments", "shares"])("hides other people's %s", async (table) => {
    expect((await bob.from(table).select("*")).data ?? []).toEqual([]);
    expect((await anon.from(table).select("*")).data ?? []).toEqual([]);
  });

  it("shows each person only their own profile", async () => {
    expect((await bob.from("profiles").select("id")).data).toEqual([{ id: bobId }]);
  });

  it("doesn't leak through search or memory lookup", async () => {
    expect((await bob.rpc("search_conversations", { p_query: "marmalade" })).data).toEqual([]);
    expect((await bob.rpc("match_memories", { p_query: "marmalade" })).data).toEqual([]);
  });

  it("refuses changes to other people's data", async () => {
    await bob.from("memories").update({ content: "hacked" }).eq("id", memory);
    await bob.from("memories").delete().eq("id", memory);
    await bob.from("conversations").delete().eq("id", chat);
    expect((await admin.from("memories").select("content").eq("id", memory).single()).data).toEqual({ content: "Alice loves marmalade" });
    expect((await admin.from("conversations").select("id").eq("id", chat)).data).toHaveLength(1);
  });

  it("refuses to plant data in someone else's account", async () => {
    expect((await bob.from("memories").insert({ user_id: aliceId, content: "planted" })).error).not.toBeNull();
    for (const user_id of [aliceId, bobId]) {
      const row = { conversation_id: chat, user_id, role: "user", content: "planted" };
      expect((await bob.from("messages").insert(row)).error).not.toBeNull();
    }
  });

  it("can't make yourself an administrator, lift a limit or a suspension", async () => {
    for (const patch of [{ role: "admin" }, { status: "active" }, { daily_message_limit: 9999 }, { granted_plan: "ultra" }]) {
      expect((await bob.from("profiles").update(patch).eq("id", bobId)).error).not.toBeNull();
    }
    expect((await admin.from("profiles").select("role").eq("id", bobId).single()).data).toEqual({ role: "user" });
  });

  it("keeps platform tables and admin functions private", async () => {
    for (const client of [bob, anon]) {
      for (const table of ["models", "app_settings", "usage_events", "error_logs", "audit_log", "rate_limits", "subscriptions", "plans", "usage_windows", "credit_charges", "media_models", "public_profiles", "posts", "post_likes", "post_comments", "follows", "reports"]) {
        expect((await client.from(table).select("*")).error, table).not.toBeNull();
      }
      const calls: [string, object][] = [
        ["make_admin", { admin_email: "x@example.test" }],
        ["admin_overview", { p_days: 7 }],
        ["admin_users", { p_search: "", p_limit: 5, p_offset: 0 }],
        ["month_spend", {}],
        ["plan_status", { p_user: aliceId }],
        ["hold_credits", { p_user: bobId, p_kind: "chat", p_amount: 0, p_count: 1, p_unlimited: true, p_reply: false }],
        ["settle_credits", { p_charge: crypto.randomUUID(), p_amount: 0 }],
        ["take_jobs", {}],
        ["storage_used", { p_user: aliceId }],
        ["admin_tools", { p_since: new Date().toISOString() }],
        ["community_feed", { p_viewer: aliceId }],
        ["hit_rate_limit", { p_key: "x", p_window_seconds: 60, p_max: 5 }],
      ];
      for (const [name, args] of calls) expect((await client.rpc(name, args)).error, name).not.toBeNull();
    }
  });

  it("keeps files private", async () => {
    const path = `${aliceId}/file-1`;
    for (const client of [bob, anon]) {
      const files = client.storage.from("attachments");
      expect((await files.download(path)).error).not.toBeNull();
      expect((await files.createSignedUrl(path, 60)).error).not.toBeNull();
      expect((await files.upload(`${aliceId}/planted`, new Blob(["x"], { type: "text/plain" }))).error).not.toBeNull();
      await files.remove([path]);
      expect((await fetch(files.getPublicUrl(path).data.publicUrl)).ok).toBe(false);
    }
    expect((await alice.storage.from("attachments").download(path)).error).toBeNull();
  });

  it("counts rate limits correctly under simultaneous requests", async () => {
    const key = `test:${crypto.randomUUID()}`;
    const hits = await Promise.all(
      Array.from({ length: 20 }, () => admin.rpc("hit_rate_limit", { p_key: key, p_window_seconds: 60, p_max: 5 })),
    );
    expect(hits.filter((h) => h.data === true)).toHaveLength(5);
  });

  const hold = async (p_user: string, p_amount: number, p_count = 1, p_reply = false) =>
    (await admin.rpc("hold_credits", { p_user, p_kind: "test", p_amount, p_count, p_unlimited: false, p_reply })).data![0] as { outcome: string; ids: string[] | null };
  const status = async (id: string) => (await admin.rpc("plan_status", { p_user: id })).data![0] as { plan: string; used: number; credit_limit: number };

  it("never lets simultaneous requests spend more credits than there are", async () => {
    const { credit_limit } = await status(bobId);
    const each = Math.floor(credit_limit / 5);
    const holds = await Promise.all(Array.from({ length: 15 }, () => hold(bobId, each)));
    expect(holds.filter((h) => h.outcome === "ok")).toHaveLength(5);
    expect(holds.filter((h) => h.outcome === "short")).toHaveLength(10);
    const ids = holds.flatMap((h) => h.ids ?? []);
    // Finishing the same job many times over charges once.
    await Promise.all(ids.flatMap((id) => [1, 2, 3].map(() => admin.rpc("settle_credits", { p_charge: id, p_amount: 1 }))));
    expect((await status(bobId)).used).toBe(5);
    await admin.rpc("settle_credits", { p_charge: ids[0], p_amount: 0 });
    expect((await status(bobId)).used).toBe(5);
  });

  it("never charges past zero when something costs more than expected", async () => {
    const { credit_limit } = await status(bobId);
    const { ids } = await hold(bobId, 10);
    await admin.rpc("settle_credits", { p_charge: ids![0], p_amount: 10_000_000 });
    expect((await status(bobId)).used).toBe(credit_limit);
    expect((await hold(bobId, 1)).outcome).toBe("short");
    expect((await admin.rpc("hold_credits", { p_user: bobId, p_kind: "test", p_amount: -50, p_count: 1, p_unlimited: false, p_reply: false })).error).not.toBeNull();
  });

  it("limits paid plans by 5-hour session and by week, and each refills at its own time", async () => {
    const id = (await admin.auth.admin.createUser({ email: `limits${Date.now()}@example.test`, email_confirm: true })).data.user!.id;
    await admin.from("profiles").update({ granted_plan: "pro" }).eq("id", id);
    type Limit = { id: string; used: number; limit: number; resets: string | null };
    const now = async () => (await admin.rpc("plan_status", { p_user: id })).data![0] as { used: number; credit_limit: number; resets: string; limits: Limit[] };
    const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
    const start = await now();
    expect(start.limits.map((l) => [l.id, l.used, l.resets])).toEqual([["session", 0, null], ["week", 0, null]]);
    const [session, week] = start.limits.map((l) => l.limit);
    // Everything at once still can't pass the session limit.
    const holds = await Promise.all(Array.from({ length: 9 }, () => hold(id, Math.floor(session / 3))));
    expect(holds.filter((h) => h.outcome === "ok")).toHaveLength(3);
    const full = await now();
    expect(full).toMatchObject({ used: Math.floor(session / 3) * 3, credit_limit: session });
    expect((Date.parse(full.resets) - Date.now()) / 3_600_000).toBeCloseTo(5, 1);
    // Nothing can be charged past it either.
    await admin.rpc("settle_credits", { p_charge: holds.find((h) => h.ids)!.ids![0], p_amount: 9_999_999 });
    expect((await now()).used).toBe(session);
    // Five hours later the session is new, and the week remembers.
    const back = async (hours: number) => {
      const then = ago(hours);
      await admin.from("credit_charges").update({ created_at: then }).eq("user_id", id);
      await admin.from("usage_windows").update({ session_start: then, week_start: then }).eq("user_id", id);
    };
    await back(5.1);
    expect((await now()).limits).toMatchObject([{ used: 0, resets: null }, { used: session }]);
    expect((await hold(id, week - session)).outcome).toBe("ok");
    const spent = await now();
    expect(spent.limits[1]).toMatchObject({ used: week });
    // Both are used up now, so the one that takes longer is the one to wait for.
    expect(Date.parse(spent.resets)).toBe(Date.parse(spent.limits[1].resets!));
    await back(6);
    expect((await hold(id, 1)).outcome).toBe("short");
    await back(24 * 7 + 1);
    expect((await now()).limits.map((l) => l.used)).toEqual([0, 0]);
    expect((await hold(id, 1)).outcome).toBe("ok");
    await admin.auth.admin.deleteUser(id);
  });

  it("lets a free account start only one reply at a time", async () => {
    const holds = await Promise.all(Array.from({ length: 8 }, () => hold(aliceId, 1, 1, true)));
    expect(holds.map((h) => h.outcome).sort()).toEqual([...Array(7).fill("busy"), "ok"]);
    await admin.rpc("settle_credits", { p_charge: holds.find((h) => h.ids)!.ids![0], p_amount: 0 });
    expect((await hold(aliceId, 1, 1, true)).outcome).toBe("ok");
  });

  it("doesn't refill the free allowance for a new account on the same inbox", async () => {
    const name = `carol${Date.now()}`;
    const create = async (email: string) => (await admin.auth.admin.createUser({ email, email_confirm: true })).data.user!.id;
    const first = await create(`${name}@example.test`);
    const { ids } = await hold(first, 1);
    await admin.rpc("settle_credits", { p_charge: ids![0], p_amount: 10_000_000 });
    await admin.auth.admin.deleteUser(first);
    const second = await create(`${name}+again@example.test`);
    expect((await hold(second, 1)).outcome).toBe("short");
    await admin.auth.admin.deleteUser(second);
  });

  it("keeps creations, folders, characters, voices, series and films to their owner", async () => {
    const add = async (table: string, row: object) => {
      const { data, error } = await admin.from(table).insert({ user_id: aliceId, ...row }).select("id").single();
      expect(error, table).toBeNull();
      return data!.id as string;
    };
    const folder = await add("folders", { name: "Secret" });
    const creation = await add("creations", { kind: "document", title: "Secret", prompt: "", folder_id: folder });
    const film = await add("films", { idea: "Secret", settings: {} });
    const series = await add("series", { name: "Secret" });
    const rows = { folders: folder, creations: creation, films: film, series };
    for (const client of [bob, anon]) {
      for (const [table, id] of Object.entries(rows)) {
        expect((await client.from(table).select("id").eq("id", id)).data ?? [], table).toEqual([]);
        await client.from(table).delete().eq("id", id);
        await client.from(table).update({ title: "hacked", name: "hacked" }).eq("id", id);
      }
      for (const table of ["characters", "designed_voices"]) expect((await client.from(table).select("id").eq("user_id", aliceId)).data ?? [], table).toEqual([]);
    }
    for (const [table, id] of Object.entries(rows)) expect((await admin.from(table).select("id").eq("id", id)).data, table).toHaveLength(1);
    expect((await alice.from("creations").select("id").eq("id", creation)).data).toHaveLength(1);
    // Bob can't file his own work in Alice's folder either.
    const { data: mine } = await admin.from("creations").insert({ user_id: bobId, kind: "document", title: "Mine", prompt: "" }).select("id").single();
    expect((await bob.from("creations").update({ folder_id: folder }).eq("id", mine!.id)).error).not.toBeNull();
  });

  it("doesn't let people fake a creation, a saved voice, or what something cost", async () => {
    expect((await bob.from("creations").insert({ user_id: bobId, kind: "image", title: "x", prompt: "", status: "ready", storage_path: `${aliceId}/file-1` })).error).not.toBeNull();
    const { data: mine } = await admin.from("creations").insert({ user_id: bobId, kind: "document", title: "Mine", prompt: "" }).select("id").single();
    for (const patch of [{ status: "ready" }, { storage_path: `${aliceId}/file-1` }, { user_id: aliceId }, { kind: "video" }]) expect((await bob.from("creations").update(patch).eq("id", mine!.id)).error, JSON.stringify(patch)).not.toBeNull();
    expect((await bob.from("characters").insert({ user_id: bobId, name: "x", voice: {} })).error).not.toBeNull();
    expect((await bob.from("films").insert({ user_id: bobId, idea: "x", settings: {} })).error).not.toBeNull();
    expect((await bob.from("films").update({ status: "ready" }).eq("user_id", bobId)).error).not.toBeNull();
  });
});
