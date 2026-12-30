import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Sources } from "@/components/chat/message";
import { Mark, Wordmark } from "@/components/logo";
import { Markdown } from "@/components/markdown";
import { brand } from "@/config/brand";
import { buttonClass } from "@/lib/button-class";
import { fullDate } from "@/lib/format";
import { getSettings } from "@/lib/server/settings";
import { adminClient } from "@/lib/supabase/admin";
import type { Source } from "@/lib/types";

interface Shared {
  title: string;
  created_at: string;
  snapshot: { role: "user" | "assistant"; content: string; sources: Source[]; model: string | null; files: string[] }[];
}

const load = cache(async (id: string): Promise<Shared | null> => {
  if (!/^[\w-]{20,64}$/.test(id) || !(await getSettings()).sharing_enabled) return null;
  const { data } = await adminClient().from("shares").select("title, snapshot, created_at").eq("id", id).maybeSingle();
  return data as Shared | null;
});

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const share = await load((await params).id);
  // Shared by link, not published: keep it out of search engines.
  return { title: share?.title ?? "Shared chat", robots: { index: false, follow: false } };
}

export default async function SharePage({ params }: Props) {
  const share = await load((await params).id);
  if (!share) notFound();
  return (
    <div className="min-h-dvh px-4 pb-16 sm:px-6">
      <header className="mx-auto flex h-16 max-w-[46rem] items-center justify-between">
        <Link href="/" className="rounded-lg">
          <Wordmark />
        </Link>
        <Link href="/chat" className={buttonClass("secondary", "sm")}>
          Start your own chat
        </Link>
      </header>
      <main className="mx-auto max-w-[46rem]">
        <h1 className="font-display mt-6 text-3xl leading-tight font-semibold tracking-tight text-balance">{share.title}</h1>
        <p className="mt-2 border-b border-line pb-6 text-sm text-ink-3">
          Someone shared this chat with {brand.assistant} on {fullDate(share.created_at)}. AI can make mistakes.
        </p>
        <div className="mt-8 space-y-8">
          {share.snapshot.map((m, i) =>
            m.role === "user" ? (
              <article key={i} aria-label="Question" className="flex flex-col items-end gap-1.5">
                {m.files.length > 0 && <p className="text-sm text-ink-3">Attached: {m.files.join(", ")}</p>}
                {m.content && (
                  <div className="max-w-[85%] rounded-[20px] rounded-br-md bg-bubble px-4 py-2.5 leading-relaxed wrap-anywhere whitespace-pre-wrap">{m.content}</div>
                )}
              </article>
            ) : (
              <article key={i} aria-label={brand.assistant}>
                <p className="mb-2 flex items-center gap-2 text-sm text-ink-3">
                  <Mark size={18} /> {m.model}
                </p>
                <Markdown text={m.content} />
                <Sources sources={m.sources} />
              </article>
            ),
          )}
        </div>
      </main>
    </div>
  );
}
