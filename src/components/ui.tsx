"use client";

import { Loader } from "lucide-react";
import Link from "next/link";
import { forwardRef, useId } from "react";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
export const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");
export const compactInr = (n: number) =>
  n >= 1e7 ? `₹${+(n / 1e7).toFixed(2)} Cr` : n >= 1e5 ? `₹${+(n / 1e5).toFixed(2)} L` : n >= 1e3 ? `₹${+(n / 1e3).toFixed(1)}K` : inr(n);

// ---------- Button ----------

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

const VARIANT: Record<Variant, string> = {
  primary: "bg-brand text-brand-fg hover:bg-brand-hover",
  secondary: "border border-line-strong bg-surface text-fg hover:bg-surface-2",
  ghost: "text-brand hover:bg-brand-soft",
  danger: "bg-[#ff3b30] text-white hover:bg-[#e0352b]",
};
const SIZE: Record<Size, string> = {
  sm: "min-h-9 gap-1.5 rounded-full px-3.5 text-[13px]",
  md: "min-h-11 gap-2 rounded-full px-4.5 text-[15px]",
  lg: "min-h-12 gap-2 rounded-full px-6 text-[17px]",
};

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; loading?: boolean; icon?: React.ReactNode };

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", loading, icon, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cx(
        "focus-ring inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap transition-[background-color,transform] duration-150 select-none disabled:pointer-events-none disabled:opacity-40",
        VARIANT[variant],
        SIZE[size],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader className="h-4 w-4 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
});

export function ButtonLink({ href, variant = "secondary", size = "md", icon, className, children }: { href: string; variant?: Variant; size?: Size; icon?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <Link href={href} className={cx("focus-ring inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap transition-colors", VARIANT[variant], SIZE[size], className)}>
      {icon}
      {children}
    </Link>
  );
}

export function IconButton({ label, className, children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button aria-label={label} title={label} className={cx("focus-ring inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-2 hover:text-fg disabled:opacity-40", className)} {...rest}>
      {children}
    </button>
  );
}

// ---------- Badge ----------

export type Tone = "neutral" | "brand" | "green" | "amber" | "red" | "sky" | "violet";

const BADGE_INK: Record<Tone, string> = {
  neutral: "text-subtle",
  brand: "text-brand-ink",
  sky: "text-brand-ink",
  violet: "text-subtle",
  green: "text-[#248a3d] dark:text-[#30d158]",
  amber: "text-[#b25000] dark:text-[#ffb340]",
  red: "text-[#d70015] dark:text-[#ff6961]",
};

/** Quiet text label. Colour is reserved for status (green / amber / red); no pills. */
export function Badge({ tone = "neutral", className, children, icon }: { tone?: Tone; className?: string; children: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <span className={cx(BADGE_INK[tone], "inline-flex items-center gap-1 text-[12px] leading-4 font-medium whitespace-nowrap tabular-nums", className)}>
      {icon}
      {children}
    </span>
  );
}

// ---------- Card ----------

export function Card({ children, className = "", as: As = "section" }: { children: React.ReactNode; className?: string; as?: "section" | "div" | "article" }) {
  return <As className={cx("rounded-xl border border-line bg-surface", className)}>{children}</As>;
}

export function CardHeader({ title, subtitle, icon, right, className }: { title: React.ReactNode; subtitle?: React.ReactNode; icon?: React.ReactNode; right?: React.ReactNode; className?: string }) {
  return (
    <div className={cx("flex flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-4", className)} data-icon={icon ? "" : undefined}>
      <div className="flex min-w-0 items-start gap-3">
        <div className="min-w-0">
          <h2 className="t-headline text-fg">{title}</h2>
          {subtitle && <p className="mt-0.5 text-[13px] text-muted">{subtitle}</p>}
        </div>
      </div>
      {right}
    </div>
  );
}

// ---------- Form fields ----------

export function Field({ label, hint, error, children, className, htmlFor, optional }: { label: string; hint?: React.ReactNode; error?: string; children: React.ReactNode; className?: string; htmlFor?: string; optional?: boolean }) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="flex items-baseline justify-between text-[13px] font-medium text-muted">
        {label}
        {optional && <span className="text-[11px] font-normal text-subtle">Optional</span>}
      </label>
      <div className="mt-1.5">{children}</div>
      <p role={error ? "alert" : undefined} className={cx("mt-1.5 min-h-4 text-[13px]", error ? "text-[#d70015] dark:text-[#ff6961]" : "text-subtle")}>{error || hint || " "}</p>
    </div>
  );
}

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={cx("field", className)} {...rest} />;
});

export function Select({ className, children, ...rest }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cx("field appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 20 20%22 fill=%22%238a94a6%22><path d=%22M5.5 7.5 10 12l4.5-4.5%22 stroke=%22%238a94a6%22 stroke-width=%221.6%22 fill=%22none%22 stroke-linecap=%22round%22/></svg>')] bg-[length:16px] bg-[right_10px_center] bg-no-repeat pr-9", className)} {...rest}>
      {children}
    </select>
  );
}

export function Textarea({ className, ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cx("field min-h-20 resize-y", className)} {...rest} />;
}

// ---------- Segmented control / chips ----------

export function Segmented<T extends string>({ value, onChange, options, label, size = "md" }: { value: T; onChange: (v: T) => void; options: { value: T; label: React.ReactNode; icon?: React.ReactNode }[]; label: string; size?: "sm" | "md" }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-[10px] bg-surface-3/70 p-0.5 dark:bg-surface-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            "focus-ring inline-flex items-center gap-1.5 rounded-[8px] font-medium transition-[background-color,color,box-shadow] duration-200",
            size === "sm" ? "h-8 px-3 text-xs" : "h-10 px-3.5 text-[13px]",
            value === o.value ? "bg-surface text-fg shadow-[0_1px_3px_rgb(0_0_0/0.12),0_0_0_0.5px_rgb(0_0_0/0.04)] dark:bg-surface-3" : "text-muted hover:text-fg",
          )}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Chip({ selected, onClick, children, icon }: { selected: boolean; onClick: () => void; children: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cx(
        "focus-ring inline-flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition-colors",
        selected ? "border-brand bg-brand-soft text-brand-ink" : "border-line-strong bg-surface text-muted hover:border-subtle hover:text-fg",
      )}
    >
      {icon}
      {children}
    </button>
  );
}

// ---------- Tabs ----------

export function Tabs<T extends string>({ value, onChange, tabs }: { value: T; onChange: (v: T) => void; tabs: { value: T; label: string; icon?: React.ReactNode; count?: number }[] }) {
  const id = useId();
  return (
    <div role="tablist" aria-label="Sections" className="inline-flex max-w-full gap-0.5 overflow-x-auto rounded-[10px] bg-surface-3/70 p-0.5 [scrollbar-width:none] dark:bg-surface-2">
      {tabs.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            role="tab"
            id={`${id}-${t.value}`}
            aria-selected={active}
            onClick={() => onChange(t.value)}
            onKeyDown={(e) => {
              const i = tabs.findIndex((x) => x.value === value);
              if (e.key === "ArrowRight") onChange(tabs[(i + 1) % tabs.length].value);
              if (e.key === "ArrowLeft") onChange(tabs[(i - 1 + tabs.length) % tabs.length].value);
            }}
            className={cx(
              "focus-ring inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[8px] px-3.5 text-[13px] font-medium transition-[background-color,color,box-shadow] duration-200 [&>svg]:hidden sm:[&>svg]:inline",
              active ? "bg-surface text-fg shadow-[0_1px_3px_rgb(0_0_0/0.12),0_0_0_0.5px_rgb(0_0_0/0.04)] dark:bg-surface-3" : "text-muted hover:text-fg",
            )}
          >
            {t.icon}
            {t.label}
            {t.count !== undefined && <span className="text-[12px] text-subtle tabular-nums">{t.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

// ---------- Small display pieces ----------

export function Stat({ label, value, sub, icon }: { label: string; value: React.ReactNode; sub?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-5 py-4" data-icon={icon ? "" : undefined}>
      <div className="text-[13px] text-muted">
        {label}
      </div>
      <div className="mt-1 text-[22px] font-semibold tracking-[-0.02em] text-fg tabular-nums">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-subtle">{sub}</div>}
    </div>
  );
}

export function Progress({ value, tone = "brand", label }: { value: number; tone?: "brand" | "green"; label?: string }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label} className="h-1 w-full overflow-hidden rounded-full bg-surface-3">
      <div className={cx("h-full rounded-full transition-[width] duration-300 ease-out", tone === "green" ? "bg-[#34c759]" : "bg-brand")} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: React.ReactNode; title: string; body: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-start px-6 py-14" data-icon={icon ? "" : undefined}>
      <h3 className="t-headline text-fg">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}


export function GithubIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" className={className} aria-hidden>
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}
