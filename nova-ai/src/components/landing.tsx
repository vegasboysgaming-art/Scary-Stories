"use client";

import { ArrowUp } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { DRAFT_KEY } from "@/components/chat/composer";
import { Mark, Wordmark } from "@/components/logo";
import { brand } from "@/config/brand";
import { buttonClass } from "@/lib/button-class";

const ABILITIES = [
  { title: "Work from your own files", body: "Drop in a PDF, a Word document, a spreadsheet export or a photo, and ask about what's in it." },
  { title: "Get answers from today's web", body: "It searches when a question needs current facts, and lists the pages it used so you can check." },
  { title: "Write and fix code", body: "Clean, highlighted code you can copy in one click, with an explanation at whatever depth you ask for." },
  { title: "Pick up where you left off", body: "It asks before remembering anything about you. You can read, change or delete every memory." },
  { title: "Take a different turn", body: "Edit any question or ask for another answer. Earlier versions stay one click away." },
  { title: "Talk instead of typing", body: "Dictate your message, then have the reply read back while you do something else." },
];

export function Landing() {
  const [prompt, setPrompt] = useState("");
  return (
    <div className="px-5 sm:px-8">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between">
        <Wordmark />
        <nav className="flex items-center gap-2">
          <Link href="/login" className={buttonClass("ghost")}>
            Sign in
          </Link>
          <Link href="/signup" className={`${buttonClass("primary")} max-sm:hidden`}>
            Create an account
          </Link>
        </nav>
      </header>
      <main className="mx-auto max-w-6xl">
        <section className="relative mx-auto flex min-h-[min(76dvh,680px)] max-w-3xl flex-col items-center justify-center py-14 text-center">
          <Mark size={76} live className="mb-8 [--spin:9s]" />
          <h1 className="font-display text-[clamp(2.6rem,8vw,4.75rem)] leading-[1.02] font-bold tracking-[-0.03em] text-balance">{brand.tagline}</h1>
          <p className="mt-5 max-w-xl text-lg text-pretty text-ink-2">{brand.description}</p>
          <form
            className="mt-9 flex w-full max-w-2xl items-end rounded-2xl border border-line-strong bg-raised p-2 pl-4 text-left shadow-float focus-within:border-accent"
            onSubmit={(e) => {
              e.preventDefault();
              if (prompt.trim()) sessionStorage.setItem(DRAFT_KEY, prompt.trim());
              window.location.assign("/signup");
            }}
          >
            <label htmlFor="ask" className="sr-only">
              Your question
            </label>
            <textarea
              id="ask"
              rows={2}
              value={prompt}
              maxLength={4000}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              placeholder="What are you trying to work out?"
              className="block w-full resize-none bg-transparent py-1.5 text-base outline-none placeholder:text-ink-3 focus-visible:outline-none"
            />
            <button type="submit" aria-label="Continue" className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-accent text-on-accent hover:brightness-110">
              <ArrowUp size={20} />
            </button>
          </form>
          <p className="mt-3 text-sm text-ink-3">Your first creation is free. Make an account and your question will be waiting for you.</p>
        </section>
        <section aria-label="What it does" className="border-t border-line py-16">
          <dl className="grid gap-x-12 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {ABILITIES.map((a) => (
              <div key={a.title}>
                <dt className="font-display text-xl font-semibold tracking-tight">{a.title}</dt>
                <dd className="mt-2 text-ink-2">{a.body}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-line py-6 text-sm text-ink-3">
        <span>{brand.name}</span>
        <span>{brand.assistant} is an AI and can make mistakes.</span>
      </footer>
    </div>
  );
}
