"use client";

import { ArrowRight, ArrowUp } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useTools } from "@/components/app/nav";
import { DRAFT_KEY } from "@/components/chat/composer";
import { useCreations } from "@/lib/creations";
import type { Creation } from "@/lib/types";
import { goTo, useApp } from "@/store/app";
import { CreationDialog, CreationTile, projectPath } from "./media";

const ABOUT: Record<string, string> = {
  image: "Generate, edit, erase and enlarge pictures", video: "Turn a story into a film with voices and sound", audio: "Characters, voiceovers, sound effects and clean-up", music: "Songs and instrumentals in any style",
  code: "Build websites, scripts and Roblox games", research: "Answers with sources, marked by how sure they are", documents: "Write, summarise and export to Word, Excel or slides", community: "See what others have made",
};
/** Which tool a sentence is asking for. A guess for convenience: the person can always switch. */
const guess = (t: string) =>
  /\b(film|movie|video|animation|short|reel|clip)\b/i.test(t) ? "/video" : /\b(image|picture|photo|draw|logo|poster|illustration|wallpaper)\b/i.test(t) ? "/image" : /\b(song|music|beat|soundtrack|instrumental)\b/i.test(t) ? "/music" : "/chat";
const VERB: Record<string, string> = { "/video": "Make a film", "/image": "Make an image", "/music": "Make music", "/chat": "Ask Nova" };

export function Home() {
  const name = useApp((s) => s.profile.display_name).split(" ")[0];
  const tools = useTools().filter((t) => t.id);
  const { items, patch, drop } = useCreations({});
  const [open, setOpen] = useState<Creation | null>(null);
  const [idea, setIdea] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [hello, setHello] = useState("");
  useEffect(() => {
    const h = new Date().getHours();
    // The visitor's clock is only known in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHello(`${h < 5 ? "Up late" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"}${name ? `, ${name}` : ""}`);
  }, [name]);
  const available = ["/chat", ...tools.map((t) => t.href)];
  const target = picked ?? (available.includes(guess(idea)) ? guess(idea) : "/chat");
  const go = () => {
    if (!idea.trim()) return;
    sessionStorage.setItem(target === "/chat" ? DRAFT_KEY : "studio-idea", idea.trim());
    goTo(target);
  };
  return (
    <div className="sky min-h-full">
      <div className="mx-auto max-w-6xl px-4 pt-12 pb-10 sm:px-8 sm:pt-20">
        <p className="min-h-6 text-ink-2">{hello}</p>
        <h1 className="font-display mt-1 text-[clamp(2rem,5vw,3.25rem)] leading-[1.05] font-bold tracking-[-0.03em]">
          What will you <span className="nova-text">make</span>?
        </h1>
        <form
          onSubmit={(e) => (e.preventDefault(), go())}
          className="glass mt-7 max-w-3xl rounded-2xl p-2.5 focus-within:border-accent"
        >
          <textarea
            aria-label="Your idea" rows={2} value={idea} maxLength={10_000} onChange={(e) => setIdea(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                go();
              }
            }}
            placeholder="A two-minute mystery about a bakery door that wasn’t there yesterday"
            className="block w-full resize-none bg-transparent px-2 py-1.5 text-base outline-none placeholder:text-ink-3 focus-visible:outline-none"
          />
          <div className="mt-1 flex items-end justify-between gap-2">
            <div className="flex flex-wrap gap-1" role="group" aria-label="What to make">
              {["/chat", "/video", "/image", "/music"].filter((p) => available.includes(p)).map((p) => (
                <button
                  key={p} type="button" aria-pressed={p === target} onClick={() => setPicked(p)}
                  className={`h-8 rounded-lg px-2.5 text-sm ${p === target ? "bg-accent-soft text-ink" : "text-ink-2 hover:text-ink"}`}
                >
                  {VERB[p]}
                </button>
              ))}
            </div>
            <button type="submit" aria-label="Continue" disabled={!idea.trim()} className="nova grid size-10 shrink-0 place-items-center rounded-xl disabled:opacity-40">
              <ArrowUp size={19} />
            </button>
          </div>
        </form>

        <section aria-label="Tools" className="mt-12 grid gap-x-8 sm:grid-cols-2">
          {tools.map(({ href, label, icon: Icon, id }) => (
            <Link key={href} href={href} className="group flex items-center gap-4 border-t border-line py-4">
              <Icon size={21} className="shrink-0 text-accent" />
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{label.replace(/^AI /, "")}</span>
                <span className="block text-sm text-ink-2">{ABOUT[id!]}</span>
              </span>
              <ArrowRight size={16} className="text-ink-3 transition-transform group-hover:translate-x-1 group-hover:text-ink" />
            </Link>
          ))}
        </section>

        {items && items.length > 0 && (
          <section className="mt-12">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="font-display text-lg font-semibold">Pick up where you left off</h2>
              <Link href="/creations" className="text-sm text-accent hover:underline">
                See everything
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {items.slice(0, 8).map((c) => (
                <CreationTile key={c.id} creation={c} square onOpen={() => (projectPath(c) ? goTo(projectPath(c)!) : setOpen(c))} />
              ))}
            </div>
          </section>
        )}
      </div>
      <CreationDialog creation={open && (items?.find((c) => c.id === open.id) ?? null)} onClose={() => setOpen(null)} onChange={patch} onDelete={drop} />
    </div>
  );
}
