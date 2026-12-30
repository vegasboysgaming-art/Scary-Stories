import clsx from "clsx";
import { useId } from "react";
import { brand } from "@/config/brand";

/** An N whose diagonal is a streak of light, ending in the star it came from. `live` makes the light travel. */
export function Mark({ size = 28, live = false, className }: { size?: number; live?: boolean; className?: string }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className={clsx("shrink-0", live && "mark-live", className)}>
      <defs>
        <linearGradient id={id} x1="4" y1="28" x2="28" y2="4" gradientUnits="userSpaceOnUse">
          <stop stopColor="#3fc8ff" />
          <stop offset=".5" stopColor="#6f7dff" />
          <stop offset="1" stopColor="#b06bff" />
        </linearGradient>
      </defs>
      <path className="mark-streak" pathLength="100" d="M7 26V8L25 25V14.5" stroke={`url(#${id})`} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <path className="mark-star" d="M25 1.5c.6 3.6 1.4 4.4 5 5-3.6.6-4.4 1.4-5 5-.6-3.6-1.4-4.4-5-5 3.6-.6 4.4-1.4 5-5Z" fill="var(--ink)" />
    </svg>
  );
}

export function Wordmark({ size = 26 }: { size?: number }) {
  return (
    <span className="flex items-center gap-2.5">
      <Mark size={size} />
      <span className="font-display text-[17px] font-bold tracking-tight whitespace-nowrap">{brand.name}</span>
    </span>
  );
}
