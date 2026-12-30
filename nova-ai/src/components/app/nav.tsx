"use client";

import clsx from "clsx";
import { Gem, LogOut, Search, Shield, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Mark, Wordmark } from "@/components/logo";
import { Menu } from "@/components/ui";
import { compact, whole } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import { useApp, useAppStore } from "@/store/app";
import { TOOLS } from "./tools";

export function useTools() {
  const off = useApp((s) => s.features.disabledTools);
  return TOOLS.filter((t) => !t.id || !off.includes(t.id));
}

export function CreditsLink({ rail }: { rail?: boolean }) {
  const plan = useApp((s) => s.plan);
  const left = plan.limit === null ? null : Math.max(0, plan.limit - plan.used);
  const label = left === null ? "Unlimited credits" : `${whole(left)} credits left`;
  if (rail)
    return (
      <Link href="/plans" title={label} aria-label={label} className="grid size-11 place-items-center rounded-xl text-ink-2 hover:bg-ink/8 hover:text-ink">
        <span className="grid place-items-center text-[11px] leading-tight">
          <Gem size={16} className="text-accent" />
          {left === null ? "∞" : compact(left)}
        </span>
      </Link>
    );
  return (
    <Link href="/plans" className="block rounded-xl border border-line bg-raised/60 px-3 py-2.5 hover:border-line-strong">
      <span className="flex items-center justify-between text-sm">
        <span className="font-medium">{plan.plan_name}</span>
        <span className="text-ink-2">{label}</span>
      </span>
      {plan.limit !== null && (
        <span className="mt-2 block h-1 overflow-hidden rounded-full bg-ink/10">
          <span className="nova block h-full rounded-full" style={{ width: `${plan.limit ? ((left ?? 0) / plan.limit) * 100 : 0}%` }} />
        </span>
      )}
    </Link>
  );
}

export function AccountMenu({ rail }: { rail?: boolean }) {
  const store = useAppStore();
  const profile = useApp((s) => s.profile);
  const name = profile.display_name || profile.email.split("@")[0];
  return (
    <Menu
      label="Account"
      width={240}
      trigger={(p) => (
        <button {...p} type="button" aria-label={rail ? "Account" : undefined} className={clsx("flex items-center gap-2.5 rounded-xl text-left hover:bg-ink/5", rail ? "p-1.5" : "w-full p-2")}>
          <span className="nova grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold uppercase">{name[0]}</span>
          {!rail && (
            <span className="min-w-0">
              <span className="block truncate text-[15px] leading-tight font-medium">{name}</span>
              <span className="block truncate text-[13px] text-ink-3">{profile.email}</span>
            </span>
          )}
        </button>
      )}
      items={[
        { label: "Settings", icon: <Settings size={16} />, onSelect: () => store.getState().set({ settings: "general", drawerOpen: false }) },
        {
          label: "Sign out",
          icon: <LogOut size={16} />,
          onSelect: async () => {
            await createClient().auth.signOut({ scope: "local" });
            window.location.href = "/login";
          },
        },
      ]}
    />
  );
}

/** The main navigation: a full list, or a narrow rail beside the chat list. */
export function MainNav({ rail }: { rail?: boolean }) {
  const store = useAppStore();
  const pathname = usePathname();
  const tools = useTools();
  const admin = useApp((s) => s.profile.role === "admin");
  const close = () => store.getState().set({ drawerOpen: false });
  const item = (on: boolean) =>
    clsx(
      "flex items-center gap-3 transition-colors",
      rail ? "size-11 justify-center rounded-xl" : "h-10 rounded-[10px] px-3 text-[15px]",
      on ? "bg-accent-soft font-medium text-ink shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent)_35%,transparent)] [&_svg]:text-accent" : "text-ink-2 hover:bg-ink/6 hover:text-ink",
    );
  return (
    <div className={clsx("flex h-full flex-col bg-panel pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]", rail ? "items-center" : "w-full")}>
      <div className={clsx("flex h-14 shrink-0 items-center", rail ? "justify-center" : "px-4")}>
        <Link href="/home" onClick={close} aria-label="NOVA AI home" className="rounded-lg">
          {rail ? <Mark size={28} /> : <Wordmark />}
        </Link>
      </div>
      <button
        type="button"
        aria-label="Search"
        title="Search"
        onClick={() => store.getState().set({ searchOpen: true, drawerOpen: false })}
        className={clsx("shrink-0 text-ink-2 hover:text-ink", rail ? "grid size-11 place-items-center rounded-xl hover:bg-ink/6" : "mx-3 mb-2 flex h-9 items-center gap-2.5 rounded-[10px] border border-line bg-bg/50 px-3 text-sm hover:border-line-strong")}
      >
        <Search size={rail ? 19 : 15} />
        {!rail && (
          <>
            Search everything <kbd className="ml-auto font-sans text-xs text-ink-3 max-md:hidden">Ctrl K</kbd>
          </>
        )}
      </button>
      <nav aria-label="Main" className={clsx("min-h-0 flex-1 overflow-y-auto", rail ? "space-y-1 px-2" : "space-y-0.5 px-3")}>
        {tools.map(({ href, label, icon: Icon }) => {
          const on = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link key={href} href={href} onClick={close} aria-current={on ? "page" : undefined} aria-label={rail ? label : undefined} title={rail ? label : undefined} className={item(on)}>
              <Icon size={rail ? 19 : 17} className="shrink-0" /> {!rail && label}
            </Link>
          );
        })}
        <button type="button" aria-label={rail ? "Settings" : undefined} title={rail ? "Settings" : undefined} onClick={() => store.getState().set({ settings: "general", drawerOpen: false })} className={clsx(item(false), !rail && "w-full")}>
          <Settings size={rail ? 19 : 17} className="shrink-0" /> {!rail && "Settings"}
        </button>
        {admin && (
          <Link href="/admin" prefetch={false} aria-label={rail ? "Admin dashboard" : undefined} title={rail ? "Admin dashboard" : undefined} className={item(false)}>
            <Shield size={rail ? 19 : 17} className="shrink-0" /> {!rail && "Admin dashboard"}
          </Link>
        )}
      </nav>
      <div className={clsx("shrink-0", rail ? "grid justify-items-center gap-1 py-2" : "space-y-1 p-3")}>
        <CreditsLink rail={rail} />
        <AccountMenu rail={rail} />
      </div>
    </div>
  );
}
