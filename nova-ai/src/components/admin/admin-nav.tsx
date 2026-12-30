"use client";

import clsx from "clsx";
import { ArrowLeft, Boxes, ChartColumn, Clapperboard, CreditCard, Flag, Plug, Settings, TriangleAlert, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Wordmark } from "@/components/logo";

const LINKS = [
  { href: "/admin", label: "Overview", icon: ChartColumn },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/models", label: "Chat models", icon: Boxes },
  { href: "/admin/media", label: "Media models", icon: Clapperboard },
  { href: "/admin/providers", label: "Connections", icon: Plug },
  { href: "/admin/plans", label: "Plans", icon: CreditCard },
  { href: "/admin/moderation", label: "Reports", icon: Flag },
  { href: "/admin/errors", label: "Errors", icon: TriangleAlert },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

export function AdminNav() {
  const pathname = usePathname();
  return (
    <aside className="border-line bg-panel max-md:border-b md:sticky md:top-0 md:h-dvh md:w-56 md:shrink-0 md:border-r">
      <div className="flex h-14 items-center justify-between px-4">
        <Wordmark />
        <Link href="/home" className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-[15px] text-ink-2 hover:text-ink md:hidden">
          <ArrowLeft size={16} /> App
        </Link>
      </div>
      <nav aria-label="Admin" className="flex gap-0.5 overflow-x-auto px-2 pb-2 md:flex-col">
        {LINKS.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={pathname === href ? "page" : undefined}
            className={clsx(
              "flex h-9 shrink-0 items-center gap-2.5 rounded-lg px-2.5 text-[15px]",
              pathname === href ? "bg-ink/9 font-medium" : "text-ink-2 hover:bg-ink/5 hover:text-ink",
            )}
          >
            <Icon size={16} /> {label}
          </Link>
        ))}
        <Link href="/home" className="mt-3 flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[15px] text-ink-2 hover:bg-ink/5 hover:text-ink max-md:hidden">
          <ArrowLeft size={16} /> Back to the app
        </Link>
      </nav>
    </aside>
  );
}
