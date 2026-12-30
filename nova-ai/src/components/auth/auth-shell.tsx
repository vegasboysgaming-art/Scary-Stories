import Link from "next/link";
import { Wordmark } from "@/components/logo";

export function AuthShell({ title, intro, children, footer }: { title: string; intro?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col px-5 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <header className="flex h-16 items-center">
        <Link href="/" className="rounded-lg">
          <Wordmark />
        </Link>
      </header>
      <main className="mx-auto my-auto w-full max-w-[23rem] pt-6 pb-[12vh]">
        <h1 className="font-display text-[1.75rem] leading-tight font-semibold tracking-tight text-balance">{title}</h1>
        {intro && <div className="mt-2 text-ink-2">{intro}</div>}
        <div className="mt-7">{children}</div>
        {footer && <div className="mt-6 text-[15px] text-ink-2">{footer}</div>}
      </main>
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "error"; children: React.ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`mb-5 rounded-xl border px-4 py-3 text-[15px] ${tone === "error" ? "border-ember/40 bg-ember-soft" : "border-accent/40 bg-accent-soft"}`}
    >
      {children}
    </p>
  );
}
