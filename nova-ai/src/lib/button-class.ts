import clsx from "clsx";

export type Variant = "primary" | "secondary" | "ghost" | "danger";

export const buttonClass = (variant: Variant = "primary", size: "sm" | "md" = "md") =>
  clsx(
    "inline-flex items-center justify-center gap-2 rounded-[10px] font-medium whitespace-nowrap transition-colors disabled:opacity-50",
    size === "sm" ? "h-8 px-3 text-sm" : "h-10 px-4 text-[15px]",
    variant === "primary" && "nova font-semibold shadow-[0_6px_24px_-8px_rgb(111_125_255/0.7)] hover:brightness-110",
    variant === "secondary" && "border border-line-strong bg-raised hover:bg-panel",
    variant === "ghost" && "text-ink-2 hover:bg-panel hover:text-ink",
    variant === "danger" && "border border-ember/50 text-ember hover:bg-ember-soft",
  );
