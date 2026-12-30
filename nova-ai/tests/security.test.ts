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
    for (const patch of [{ role: "admin" }, { status: "active" }, { daily_message_limit: 9999 }, { free_tokens_used: 0 }, { complimentary_pro: true }, { free_reply_until: null }]) {
      expect((await bob.from("profiles").update(patch).eq("id", bobId)).error).not.toBeNull();
    }
    expect((await admin.from("profiles").select("role").eq("id", bobId).single()).data).toEqual({ role: "user" });
  });

  it("keeps platform tables and admin functions private", async () => {
    for (const client of [bob, anon]) {
      for (const table of ["models", "app_settings", "usage_events", "error_logs", "audit_log", "rate_limits", "subscriptions", "free_allowances"]) {
        expect((await client.from(table).select("*")).error, table).not.toBeNull();
      }
      const calls: [string, object][] = [
        ["make_admin", { admin_email: "x@example.test" }],
        ["admin_overview", { p_days: 7 }],
        ["admin_users", { p_search: "", p_limit: 5, p_offset: 0 }],
        ["month_spend", {}],
        ["plan_status", { p_user: aliceId }],
        ["claim_reply", { p_user: bobId }],
        ["settle_free_reply", { p_user: bobId, p_tokens: -5000 }],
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

  it("lets a free account start only one reply at a time", async () => {
    const claims = await Promise.all(Array.from({ length: 8 }, () => admin.rpc("claim_reply", { p_user: bobId })));
    expect(claims.map((c) => c.data).sort()).toEqual([...Array(7).fill("busy"), "free"]);
    await admin.rpc("settle_free_reply", { p_user: bobId, p_tokens: 0 });
    expect((await admin.rpc("claim_reply", { p_user: bobId })).data).toBe("free");
    await admin.rpc("settle_free_reply", { p_user: bobId, p_tokens: 0 });
  });

  it("doesn't refill the free allowance for a new account on the same inbox", async () => {
    const name = `carol${Date.now()}`;
    const create = async (email: string) => (await admin.auth.admin.createUser({ email, email_confirm: true })).data.user!.id;
    const first = await create(`${name}@example.test`);
    await admin.rpc("settle_free_reply", { p_user: first, p_tokens: 2_000_000_000 });
    expect((await admin.rpc("claim_reply", { p_user: first })).data).toBe("spent");
    await admin.auth.admin.deleteUser(first);
    const second = await create(`${name}+again@example.test`);
    expect((await admin.rpc("claim_reply", { p_user: second })).data).toBe("spent");
    await admin.auth.admin.deleteUser(second);
  });
});
