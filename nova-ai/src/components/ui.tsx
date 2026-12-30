"use client";

import clsx from "clsx";
import { Check, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { buttonClass, type Variant } from "@/lib/button-class";
import { Mark } from "./logo";

export { buttonClass };

export function Button({
  variant,
  size,
  busy,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md"; busy?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      disabled={props.disabled || busy}
      aria-busy={busy || undefined}
      className={clsx(buttonClass(variant, size), className)}
    >
      {children}
    </button>
  );
}

export function IconButton({
  label,
  className,
  active,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; active?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={clsx(
        "grid size-9 shrink-0 place-items-center rounded-lg text-ink-2 transition-colors hover:bg-ink/8 hover:text-ink disabled:pointer-events-none disabled:opacity-40",
        active && "bg-accent-soft text-accent hover:bg-accent-soft hover:text-accent",
        className,
      )}
    />
  );
}

export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description?: ReactNode;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-6 py-3">
      <div className="min-w-0">
        <label htmlFor={id} className="font-medium">
          {label}
        </label>
        {description && <p className="mt-0.5 text-sm text-ink-2">{description}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={clsx(
          "relative mt-0.5 h-6 w-10 shrink-0 rounded-full transition-colors disabled:opacity-50",
          checked ? "bg-accent" : "bg-line-strong",
        )}
      >
        <span
          className={clsx(
            "absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform",
            checked && "translate-x-4",
          )}
        />
      </button>
    </div>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: ReactNode;
  children: (props: { id: string; "aria-describedby"?: string }) => ReactNode;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      {children({ id, "aria-describedby": hint ? `${id}-hint` : undefined })}
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-ink-3">
          {hint}
        </p>
      )}
    </div>
  );
}

/** A native modal dialog, so focus trapping, Escape and screen-reader behaviour come from the browser. */
export function Dialog({
  open,
  onClose,
  title,
  children,
  className,
  bare,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  className?: string;
  bare?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (open && dialog && !dialog.open) dialog.showModal();
  }, [open]);
  if (!open) return null;
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      className={clsx(
        "fade m-auto max-h-[min(85dvh,760px)] w-[calc(100vw-24px)] overflow-hidden rounded-2xl border border-line bg-raised p-0 text-ink shadow-float",
        className ?? "max-w-md",
      )}
    >
      {bare ? (
        children
      ) : (
        <div className="flex max-h-[inherit] flex-col">
          <div className="flex items-center justify-between gap-4 px-5 pt-4 pb-2">
            <h2 className="font-display text-lg font-semibold">{title}</h2>
            <IconButton label="Close" onClick={onClose} className="-mr-2">
              <X size={18} />
            </IconButton>
          </div>
          <div className="overflow-y-auto px-5 pb-5">{children}</div>
        </div>
      )}
    </dialog>
  );
}

export function ConfirmDialog({
  open,
  title,
  body,
  action,
  onConfirm,
  onClose,
  typeToConfirm,
}: {
  open: boolean;
  title: string;
  body: ReactNode;
  action: string;
  onConfirm: () => Promise<unknown> | void;
  onClose: () => void;
  /** When set, the person has to type this word first. For things that can't be undone. */
  typeToConfirm?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState("");
  const close = () => {
    setTyped("");
    onClose();
  };
  return (
    <Dialog open={open} onClose={close} title={title}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await onConfirm();
            close();
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="text-ink-2">{body}</div>
        {typeToConfirm && (
          <div className="mt-4">
            <Field label={`Type “${typeToConfirm}” to confirm`}>
              {(p) => <input {...p} className="field" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />}
            </Field>
          </div>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="danger"
            busy={busy}
            disabled={Boolean(typeToConfirm) && typed.trim().toLowerCase() !== typeToConfirm?.toLowerCase()}
          >
            {action}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export interface MenuItem {
  label: string;
  detail?: string;
  icon?: ReactNode;
  selected?: boolean;
  danger?: boolean;
  onSelect: () => void;
}

/** A dropdown that opens next to its trigger and never leaves the viewport. */
export function Menu({
  trigger,
  items,
  label,
  align = "start",
  width = 220,
}: {
  trigger: (props: { onClick: () => void; "aria-expanded": boolean; "aria-haspopup": "menu"; ref: React.Ref<HTMLButtonElement> }) => ReactNode;
  items: MenuItem[];
  label: string;
  align?: "start" | "end";
  width?: number;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  const close = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  }, []);

  useLayoutEffect(() => {
    if (!open || !button.current || !menu.current) return;
    const b = button.current.getBoundingClientRect();
    const m = menu.current;
    const left = align === "end" ? b.right - m.offsetWidth : b.left;
    m.style.left = `${Math.max(8, Math.min(left, innerWidth - m.offsetWidth - 8))}px`;
    const below = b.bottom + 6;
    m.style.top = `${below + m.offsetHeight > innerHeight - 8 ? Math.max(8, b.top - m.offsetHeight - 6) : below}px`;
    m.querySelector<HTMLElement>("[aria-checked=true], [role^=menuitem]")?.focus({ preventScroll: true });
  }, [open, align]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!menu.current?.contains(target) && !button.current?.contains(target)) close(false);
    };
    const shut = () => close(false);
    document.addEventListener("pointerdown", outside);
    window.addEventListener("resize", shut);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("resize", shut);
    };
  }, [open, close]);

  const choice = items.some((i) => i.selected !== undefined);
  return (
    <>
      {trigger({ ref: button, onClick: () => setOpen((v) => !v), "aria-expanded": open, "aria-haspopup": "menu" })}
      {open &&
        createPortal(
          <div
            ref={menu}
            role="menu"
            aria-label={label}
            style={{ width: `min(${width}px, calc(100vw - 16px))` }}
            className="fade fixed z-50 max-h-[70dvh] overflow-y-auto rounded-xl border border-line bg-raised p-1.5 shadow-float"
            onKeyDown={(e) => {
              if (e.key === "Escape" || e.key === "Tab") {
                e.preventDefault();
                e.stopPropagation();
                close();
              }
              const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
              if (step) {
                e.preventDefault();
                const all = [...menu.current!.querySelectorAll<HTMLElement>("[role^=menuitem]")];
                all[(all.indexOf(document.activeElement as HTMLElement) + step + all.length) % all.length]?.focus();
              }
            }}
          >
            {items.map((item) => (
              <button
                key={item.label}
                type="button"
                role={choice ? "menuitemradio" : "menuitem"}
                aria-checked={choice ? Boolean(item.selected) : undefined}
                onClick={() => {
                  close();
                  item.onSelect();
                }}
                className={clsx(
                  "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[15px] hover:bg-panel focus-visible:bg-panel focus-visible:outline-none",
                  item.danger && "text-ember",
                )}
              >
                {item.icon && <span className="shrink-0 opacity-80">{item.icon}</span>}
                <span className="min-w-0 flex-1">
                  <span className="block">{item.label}</span>
                  {item.detail && <span className="block text-sm text-ink-3">{item.detail}</span>}
                </span>
                {item.selected && <Check size={16} className="shrink-0 text-accent" />}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}

export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <div role="status" className="grid h-full min-h-40 place-items-center">
      <span className="fade flex flex-col items-center gap-3 text-sm text-ink-3">
        <Mark size={34} live />
        {label}
      </span>
    </div>
  );
}
