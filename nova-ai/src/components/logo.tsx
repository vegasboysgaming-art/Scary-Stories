import clsx from "clsx";
import { brand } from "@/config/brand";

/** A star's core inside two broken shells of expanding gas. `live` sets the shells turning. */
export function Mark({ size = 28, live = false, className }: { size?: number; live?: boolean; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={clsx("shrink-0", live && "mark-live", className)}
    >
      <circle
        className="mark-shell mark-outer"
        cx="16"
        cy="16"
        r="12.5"
        stroke="var(--accent)"
        strokeWidth="3.4"
        strokeLinecap="round"
        pathLength="100"
        strokeDasharray="62 38"
        strokeDashoffset="-34"
      />
      <circle
        className="mark-shell mark-inner"
        cx="16"
        cy="16"
        r="7"
        stroke="var(--ember)"
        strokeWidth="3"
        strokeLinecap="round"
        pathLength="100"
        strokeDasharray="40 60"
        strokeDashoffset="4"
      />
      <circle className="mark-core" cx="16" cy="16" r="2.6" fill="var(--ink)" />
    </svg>
  );
}

export function Wordmark({ size = 26 }: { size?: number }) {
  return (
    <span className="flex items-center gap-2.5">
      <Mark size={size} />
      <span className="font-display text-[17px] font-bold tracking-tight">{brand.name}</span>
    </span>
  );
}
