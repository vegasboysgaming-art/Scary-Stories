import Link from "next/link";
import { Wordmark } from "@/components/logo";

export function Legal({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <div className="px-5 pt-[env(safe-area-inset-top)] sm:px-8">
      <header className="mx-auto flex h-16 max-w-3xl items-center"><Link href="/" className="rounded-lg"><Wordmark /></Link></header>
      <main className="mx-auto max-w-3xl py-10 pb-24">
        <h1 className="font-display text-4xl font-bold tracking-tight">{title}</h1>
        <p className="mt-2 text-ink-3">Last updated {updated}</p>
        <div className="prose-nova mt-8 [&_h2]:scroll-mt-6">{children}</div>
      </main>
    </div>
  );
}

export function Contact() {
  const email = process.env.CONTACT_EMAIL;
  return email ? <a href={`mailto:${email}`}>{email}</a> : <>the person who runs this site</>;
}
