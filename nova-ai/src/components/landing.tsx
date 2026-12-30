"use client";

import { ArrowUp } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { DRAFT_KEY } from "@/components/chat/composer";
import { Mark, Wordmark } from "@/components/logo";
import { TOOLS } from "@/components/app/tools";
import { brand } from "@/config/brand";
import { buttonClass } from "@/lib/button-class";

const MAKE = [
  { href: "/video", label: "Film", ask: "A lighthouse keeper finds a message meant for tomorrow" },
  { href: "/image", label: "Image", ask: "A greenhouse on the moon at dawn, wide shot" },
  { href: "/music", label: "Music", ask: "Slow piano that opens into strings" },
  { href: "/audio", label: "Voice", ask: "Welcome back to the show. Tonight, a story from the coast." },
  { href: "/chat", label: "Chat", ask: "Plan a three-day trip to Lisbon with a toddler" },
];

/** What each studio does, in the app's own order. */
const STUDIOS: Record<string, string> = {
  "/video": "Start from one sentence. NOVA writes the story, casts the voices, films each scene, matches the lips, adds music and joins it all. You approve the storyboard first.",
  "/image": "Make pictures, change parts of them, remove backgrounds, enlarge and restore. Keep the same character from one image to the next.",
  "/audio": "Narrators, characters and full cast recordings. Save a voice and it stays the same in every episode.",
  "/music": "Songs and instrumentals by style, mood and tempo, ready to drop into a film.",
  "/code": "Describe a website, a script or a Roblox game. See it run, edit the files, download the project.",
  "/research": "Reports, comparisons and fact checks. Each finding says how sure it is and where it came from.",
  "/documents": "Write documents, slides and spreadsheets, then export to Word, PowerPoint, Excel or PDF.",
  "/chat": "Ask anything, share files and photos, search today’s web, talk instead of typing.",
};

export function Landing() {
  const [to, setTo] = useState(MAKE[0]);
  const [idea, setIdea] = useState("");
  const studios = TOOLS.filter((t) => STUDIOS[t.href]).sort((a, b) => Object.keys(STUDIOS).indexOf(a.href) - Object.keys(STUDIOS).indexOf(b.href));
  return (
    <div className="sky px-5 pt-[env(safe-area-inset-top)] sm:px-8">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between">
        <Wordmark />
        <nav aria-label="Account" className="flex items-center gap-2">
          <Link href="/login" className={buttonClass("ghost")}>Sign in</Link>
          <Link href="/signup" className={`${buttonClass("primary")} max-sm:hidden`}>Create an account</Link>
        </nav>
      </header>
      <main className="mx-auto max-w-6xl">
        <section className="relative flex min-h-[min(80dvh,740px)] flex-col justify-center py-14">
          <Mark size={420} live className="pointer-events-none absolute -right-10 bottom-4 -z-10 opacity-20 [--spin:9s] max-md:hidden" />
          <h1 className="font-display max-w-3xl text-[clamp(2.7rem,8vw,5.5rem)] leading-[1] font-bold tracking-[-0.035em] text-balance">{brand.tagline}</h1>
          <p className="mt-6 max-w-xl text-lg text-pretty text-ink-2">{brand.description}</p>
          <form
            className="glass mt-10 w-full max-w-3xl rounded-2xl p-3 text-left focus-within:border-accent"
            onSubmit={(e) => {
              e.preventDefault();
              const words = idea.trim();
              if (words) sessionStorage.setItem(to.href === "/chat" ? DRAFT_KEY : "studio-idea", words);
              window.location.assign(`/signup?next=${to.href}`);
            }}
          >
            <div role="group" aria-label="What to make" className="mb-2 flex flex-wrap gap-1">
              {MAKE.map((m) => (
                <button key={m.href} type="button" aria-pressed={m === to} onClick={() => setTo(m)} className={`h-9 rounded-lg px-3.5 text-[15px] ${m === to ? "bg-accent-soft font-medium" : "text-ink-2 hover:text-ink"}`}>{m.label}</button>
              ))}
            </div>
            <div className="flex items-end gap-2 pl-1.5">
              <textarea
                aria-label="Your idea" rows={2} value={idea} maxLength={4000} placeholder={to.ask}
                className="block w-full resize-none bg-transparent py-1.5 text-base outline-none placeholder:text-ink-3 focus-visible:outline-none"
                onChange={(e) => setIdea(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    e.currentTarget.form?.requestSubmit();
                  }
                }}
              />
              <button type="submit" aria-label="Continue" className="nova grid size-11 shrink-0 place-items-center rounded-xl"><ArrowUp size={20} /></button>
            </div>
          </form>
          <p className="mt-3 text-sm text-ink-3">Free to start. Your idea will be waiting once you’ve made an account.</p>
        </section>
        <section aria-label="The studios" className="border-t border-line py-16">
          <dl>
            {studios.map(({ href, label, icon: Icon }) => (
              <div key={href} className="grid gap-x-8 gap-y-2 border-b border-line py-7 md:grid-cols-[2rem_18rem_1fr]">
                <Icon size={24} className="mt-1 text-accent" aria-hidden />
                <dt className="font-display text-2xl font-semibold tracking-tight">{label}</dt>
                <dd className="max-w-2xl text-lg text-pretty text-ink-2">{STUDIOS[href]}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="grid gap-10 pb-20 md:grid-cols-2">
          <div>
            <h2 className="font-display text-3xl font-semibold tracking-tight">On your phone and your computer</h2>
            <p className="mt-3 text-ink-2">It works in Safari and Chrome with nothing to install. To keep it on your home screen:</p>
            <ul className="mt-3 space-y-1.5 text-ink-2">
              <li><strong className="text-ink">iPhone, in Safari:</strong> tap Share, then Add to Home Screen.</li>
              <li><strong className="text-ink">Android, in Chrome:</strong> open the menu, then Install app.</li>
            </ul>
          </div>
          <div>
            <h2 className="font-display text-3xl font-semibold tracking-tight">Yours, and private</h2>
            <p className="mt-3 text-ink-2">Nobody else sees what you make unless you share it. Download it any time, and delete your account and everything in it from Settings.</p>
          </div>
        </section>
      </main>
      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-line py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-sm text-ink-3">
        <span>{brand.assistant} is an AI and can make mistakes.</span>
        <nav aria-label="Legal" className="flex gap-5">
          <Link href="/privacy" className="hover:text-ink">Privacy</Link>
          <Link href="/terms" className="hover:text-ink">Terms</Link>
        </nav>
      </footer>
    </div>
  );
}
