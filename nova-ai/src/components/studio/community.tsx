"use client";

import clsx from "clsx";
import { Flag, Heart, MessageCircle, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button, ConfirmDialog, Dialog, Field, IconButton } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { mediaUrl } from "@/lib/creations";
import { fullDate } from "@/lib/format";
import type { CommunityProfile, Post, PostComment } from "@/lib/types";
import { goTo, useAppStore } from "@/store/app";
import { Empty, Page, Tabs } from "./controls";
import { KIND_ICON } from "./media";

const KINDS = [["", "Everything"], ["image", "Images"], ["video", "Videos"], ["audio", "Audio"], ["music", "Music"]] as const;

export function Community({ handle, join }: { handle: string | null; join?: boolean }) {
  const store = useAppStore();
  const [me, setMe] = useState<CommunityProfile | null | undefined>(undefined);
  const [person, setPerson] = useState<CommunityProfile | null>(null);
  const [tab, setTab] = useState<"trending" | "latest" | "following">("trending");
  const [kind, setKind] = useState("");
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<Post | null>(null);
  const [editing, setEditing] = useState(Boolean(join));
  const load = useCallback(async (offset: number) => {
    const p = new URLSearchParams({ tab: handle ? "latest" : tab, offset: String(offset), ...(kind && { kind }), ...(handle && { handle }) });
    return api<{ posts: Post[]; more: boolean }>(`/api/community/posts?${p}`);
  }, [handle, tab, kind]);
  useEffect(() => {
    let old = false;
    load(0).then((r) => !old && (setPosts(r.posts), setMore(r.more), setError("")), (e) => !old && (setPosts([]), setError(messageOf(e))));
    return () => { old = true; };
  }, [load]);
  useEffect(() => {
    api<{ profile: CommunityProfile | null }>("/api/community/profile").then((r) => setMe(r.profile), () => setMe(null));
    if (handle) api<{ profile: CommunityProfile }>(`/api/community/profile?handle=${encodeURIComponent(handle)}`).then((r) => setPerson(r.profile), (e) => setError(messageOf(e)));
  }, [handle]);
  const change = (id: string, c: Partial<Post>) => {
    setPosts((l) => l?.map((p) => (p.id === id ? { ...p, ...c } : p)) ?? null);
    setOpen((p) => (p?.id === id ? { ...p, ...c } : p));
  };
  const like = async (p: Post) => {
    const liked = !p.liked;
    change(p.id, { liked, likes: p.likes + (liked ? 1 : -1) });
    try {
      await api(`/api/community/posts/${p.id}/like`, { method: "PUT", body: { liked } });
    } catch (e) {
      change(p.id, { liked: p.liked, likes: p.likes });
      store.getState().fail(e);
    }
  };
  const follow = async () => {
    const following = !person!.followed;
    try {
      await api("/api/community/follow", { method: "PUT", body: { handle: person!.handle, following } });
      setPerson({ ...person!, followed: following, followers: person!.followers + (following ? 1 : -1) });
    } catch (e) {
      store.getState().fail(e);
    }
  };
  return (
    <Page
      title={person ? person.display_name : "Community"} wide
      intro={person ? <>@{person.handle}. {person.followers} {person.followers === 1 ? "follower" : "followers"}, follows {person.following}. {person.bio}</> : "Things people chose to share. Yours stay private unless you post them."}
      actions={<>
        {person && !person.me && <Button variant={person.followed ? "secondary" : "primary"} onClick={follow}>{person.followed ? "Following" : "Follow"}</Button>}
        {me && !handle && <Button variant="secondary" onClick={() => goTo(`/community/${me.handle}`)}>My page</Button>}
        {me !== undefined && (!handle || person?.me) && <Button variant="secondary" onClick={() => setEditing(true)}>{me ? "Edit public profile" : "Choose a public name"}</Button>}
      </>}
    >
      {!handle && <Tabs label="Feed" value={tab} onChange={setTab} items={[{ id: "trending", label: "Trending" }, { id: "latest", label: "Latest" }, { id: "following", label: "Following" }]} />}
      <div className="mb-4 flex flex-wrap gap-1" role="group" aria-label="Type">{KINDS.map(([id, label]) => <button key={id} type="button" aria-pressed={id === kind} onClick={() => setKind(id)} className={`h-9 rounded-lg px-3 text-[15px] ${id === kind ? "bg-accent-soft font-medium" : "text-ink-2 hover:text-ink"}`}>{label}</button>)}</div>
      {error && <p role="alert" className="mb-4 text-ember">{error}</p>}
      {posts?.length ? (
        <div className="columns-2 gap-3 md:columns-3 2xl:columns-4 [&>*]:mb-3 [&>*]:break-inside-avoid">
          {posts.map((p) => (
            <article key={p.id} className="overflow-hidden rounded-xl border border-line bg-raised">
              <button type="button" className="block w-full text-left" aria-label={`Open ${p.title}`} onClick={() => setOpen(p)}><Media post={p} /></button>
              <div className="flex items-center gap-1 px-2.5 py-1.5 text-sm">
                <Link href={`/community/${p.handle}`} className="min-w-0 flex-1 truncate text-ink-2 hover:text-ink">{p.display_name}</Link>
                <Like post={p} onLike={() => like(p)} />
              </div>
            </article>
          ))}
        </div>
      ) : posts && !error && <Empty title={tab === "following" && !handle ? "Nobody you follow has posted yet" : "Nothing here yet"}>{!handle && "Open something in My Creations and choose Post to be the first."}</Empty>}
      {more && <Button variant="secondary" className="mx-auto mt-4 block" onClick={() => load(posts!.length).then((r) => (setPosts((l) => [...l!, ...r.posts.filter((p) => !l!.some((x) => x.id === p.id))]), setMore(r.more)), (e) => store.getState().fail(e))}>Show more</Button>}
      <Dialog open={open !== null} onClose={() => setOpen(null)} title={open?.title || "Post"} className="max-w-5xl">
        {open && <PostView key={open.id} post={open} joined={Boolean(me)} onLike={() => like(open)} onJoin={() => (setOpen(null), setEditing(true))} onCount={(comments) => change(open.id, { comments })} onDelete={() => (setPosts((l) => l?.filter((p) => p.id !== open.id) ?? null), setOpen(null))} />}
      </Dialog>
      {editing && me !== undefined && <ProfileDialog me={me} onClose={() => setEditing(false)} onSaved={(p) => { setMe(p); if (person?.me && p) setPerson(p); if (!p) goTo("/community"); }} />}
    </Page>
  );
}

function Media({ post: p, full }: { post: Post; full?: boolean }) {
  const Icon = KIND_ICON[p.kind];
  const shape = p.width && p.height ? `${p.width} / ${p.height}` : undefined;
  // eslint-disable-next-line @next/next/no-img-element
  if (p.mime?.startsWith("image/")) return <img src={mediaUrl(p.creation_id)} alt={p.title} loading="lazy" style={{ aspectRatio: full ? undefined : shape }} className={full ? "max-h-[66dvh] max-w-full" : "w-full"} />;
  if (p.mime?.startsWith("video/")) return <video src={full ? mediaUrl(p.creation_id) : `${mediaUrl(p.creation_id)}#t=0.1`} controls={full} muted={!full} playsInline preload="metadata" style={{ aspectRatio: shape }} className={full ? "max-h-[66dvh] w-full bg-black" : "w-full bg-black"} />;
  if (full) return <audio src={mediaUrl(p.creation_id)} controls className="w-full p-5" />;
  return <span className="sky flex aspect-[4/3] flex-col justify-between p-4"><Icon size={22} className="text-accent" /><span className="line-clamp-2 font-medium">{p.title}</span></span>;
}
const Like = ({ post: p, onLike }: { post: Post; onLike: () => void }) => (
  <button type="button" aria-pressed={p.liked} aria-label={`Like, ${p.likes} ${p.likes === 1 ? "like" : "likes"}`} onClick={onLike} className={clsx("flex h-8 items-center gap-1.5 rounded-lg px-2 tabular-nums hover:bg-ink/8", p.liked ? "text-ember" : "text-ink-2")}><Heart size={15} fill={p.liked ? "currentColor" : "none"} /> {p.likes}</button>
);

function PostView({ post: p, joined, onLike, onJoin, onCount, onDelete }: { post: Post; joined: boolean; onLike: () => void; onJoin: () => void; onCount: (n: number) => void; onDelete: () => void }) {
  const store = useAppStore();
  const [comments, setComments] = useState<PostComment[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState<{ post_id?: string; comment_id?: string } | null>(null);
  const [reason, setReason] = useState("");
  const [deleting, setDeleting] = useState(false);
  const load = useCallback(() => api<{ comments: PostComment[] }>(`/api/community/posts/${p.id}/comments`).then((r) => r.comments), [p.id]);
  useEffect(() => void load().then(setComments, () => {}), [load]);
  const attempt = async (work: () => Promise<unknown>) => {
    try {
      await work();
      return true;
    } catch (e) {
      store.getState().fail(e);
      return false;
    }
  };
  return (
    <div className="grid gap-5 md:grid-cols-[1fr_300px]">
      <div className="grid min-h-48 place-items-center overflow-hidden rounded-xl border border-line bg-bg"><Media post={p} full /></div>
      <div className="flex min-w-0 flex-col gap-3">
        <p><Link href={`/community/${p.handle}`} className="font-medium hover:underline">{p.display_name}</Link> <span className="text-sm text-ink-3">@{p.handle}, {fullDate(p.created_at)}</span></p>
        {p.caption && <p className="whitespace-pre-wrap">{p.caption}</p>}
        {p.prompt && <details className="text-sm text-ink-2"><summary>See the prompt</summary><p className="mt-1 whitespace-pre-wrap">{p.prompt}</p></details>}
        <div className="flex items-center gap-1 border-b border-line pb-2">
          <Like post={p} onLike={onLike} />
          <span className="flex items-center gap-1.5 px-2 text-sm text-ink-2"><MessageCircle size={15} /> {p.comments}</span>
          <span className="flex-1" />
          {p.mine ? <IconButton label="Take down" onClick={() => setDeleting(true)}><Trash2 size={15} /></IconButton> : <IconButton label="Report this post" onClick={() => setReporting({ post_id: p.id })}><Flag size={15} /></IconButton>}
        </div>
        <ul className="max-h-72 flex-1 space-y-3 overflow-y-auto">
          {comments.map((c) => (
            <li key={c.id} className="group text-[15px]"><Link href={`/community/${c.handle}`} className="font-medium">{c.display_name}</Link> <span className="whitespace-pre-wrap text-ink-2">{c.body}</span>
              <button type="button" className="ml-2 text-sm text-ink-3 hover:text-ink" onClick={() => c.mine || p.mine ? void attempt(async () => { await api(`/api/community/comments/${c.id}`, { method: "DELETE" }); setComments((l) => l.filter((x) => x !== c)); onCount(p.comments - 1); }) : setReporting({ comment_id: c.id })}>{c.mine || p.mine ? "Delete" : "Report"}</button>
            </li>
          ))}
        </ul>
        {joined ? (
          <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); setBusy(true); if (await attempt(async () => { await api(`/api/community/posts/${p.id}/comments`, { method: "POST", body: { body: text } }); setComments(await load()); })) { setText(""); onCount(p.comments + 1); } setBusy(false); }}>
            <input aria-label="Write a comment" placeholder="Write a comment" className="field" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
            <Button type="submit" busy={busy} disabled={!text.trim()}>Send</Button>
          </form>
        ) : <Button variant="secondary" onClick={onJoin}>Choose a public name to comment</Button>}
      </div>
      <Dialog open={reporting !== null} onClose={() => setReporting(null)} title="Report">
        <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await attempt(() => api("/api/community/report", { method: "POST", body: { ...reporting, reason } }))) { store.getState().toast("Thanks. A moderator will look at it."); setReporting(null); setReason(""); } }}>
          <Field label="What’s wrong with it?">{(f) => <textarea {...f} required className="field min-h-24" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
          <Button type="submit" className="w-full">Send report</Button>
        </form>
      </Dialog>
      <ConfirmDialog open={deleting} onClose={() => setDeleting(false)} title="Take this down?" action="Take down" body={<p>The post, its likes and its comments go. The original stays in My Creations.</p>} onConfirm={async () => { if (await attempt(() => api(`/api/community/posts/${p.id}`, { method: "DELETE" }))) onDelete(); }} />
    </div>
  );
}

function ProfileDialog({ me, onClose, onSaved }: { me: CommunityProfile | null; onClose: () => void; onSaved: (p: CommunityProfile | null) => void }) {
  const store = useAppStore();
  const [handle, setHandle] = useState(me?.handle ?? "");
  const [name, setName] = useState(me?.display_name ?? "");
  const [bio, setBio] = useState(me?.bio ?? "");
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  return (
    <Dialog open onClose={onClose} title={me ? "Public profile" : "Choose a public name"}>
      <form className="space-y-4" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          const r = await api<{ profile: CommunityProfile }>("/api/community/profile", { method: "PUT", body: { handle, display_name: name, bio } });
          onSaved(r.profile);
          onClose();
        } catch (err) {
          store.getState().fail(err);
        }
        setBusy(false);
      }}>
        <p className="text-ink-2">This is all other people see. Your email and account name stay private.</p>
        <Field label="Username" hint="3 to 24 letters, numbers or underscores.">{(p) => <input {...p} required className="field" autoCapitalize="none" maxLength={24} value={handle} onChange={(e) => setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))} />}</Field>
        <Field label="Name to show">{(p) => <input {...p} required className="field" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <Field label="About you">{(p) => <textarea {...p} className="field min-h-20" maxLength={300} value={bio} onChange={(e) => setBio(e.target.value)} />}</Field>
        <Button type="submit" busy={busy} className="w-full">Save</Button>
        {me && <Button variant="ghost" className="w-full !text-ember" onClick={() => setLeaving(true)}>Leave the community</Button>}
      </form>
      <ConfirmDialog open={leaving} onClose={() => setLeaving(false)} title="Leave the community?" action="Leave" body={<p>Your public name, posts, likes and comments are removed. Your creations stay in your library.</p>} onConfirm={async () => { try { await api("/api/community/profile", { method: "DELETE" }); onSaved(null); onClose(); } catch (e) { store.getState().fail(e); } }} />
    </Dialog>
  );
}
