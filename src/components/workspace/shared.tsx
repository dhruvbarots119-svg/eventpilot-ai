"use client";

import { CircleCheck, ShieldCheck, TriangleAlert, Wand2 } from "lucide-react";
import { useMemo, useState } from "react";
import { repairPlan, runCodeChecks, type Finding } from "@/lib/checks";
import { assignIds } from "@/lib/plan";
import type { BudgetItem, SavedEvent } from "@/lib/types";
import { Badge, Button, Card, cx, inr } from "../ui";

export type Update = (fn: (e: SavedEvent) => SavedEvent) => void;

export const localToday = () => new Date().toLocaleDateString("en-CA");

/** Code checks against the plan, using the date the plan was made as "today" (overdue tasks are not plan errors). */
export function usePlanHealth(ev: SavedEvent): Finding[] {
  return useMemo(() => runCodeChecks(ev.plan, ev.input), [ev.plan, ev.input]);
}

export function HealthCard({ ev, update, compact }: { ev: SavedEvent; update: Update; compact?: boolean }) {
  const findings = usePlanHealth(ev);
  const errors = findings.filter((f) => f.severity === "error");
  const ok = findings.length === 0;
  const fix = () =>
    update((e) => {
      const { plan } = repairPlan(e.plan, e.input);
      return { ...e, plan: assignIds(plan) };
    });
  return (
    <Card className={cx("overflow-hidden", !ok && "border-amber-300 dark:border-amber-500/40")}>
      <div className="flex items-start gap-3 p-4">
        <div className={cx("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", ok ? "tone-green" : errors.length ? "tone-red" : "tone-amber")}>
          {ok ? <ShieldCheck className="h-4.5 w-4.5" /> : <TriangleAlert className="h-4.5 w-4.5" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-fg">{ok ? "Plan health: all checks pass" : `Plan health: ${findings.length} issue${findings.length === 1 ? "" : "s"}`}</p>
          <p className="mt-0.5 text-[13px] text-muted">
            {ok ? "The budget adds up exactly, dates fit the timeline, and the checklist covers your guest count." : "Your edits broke a rule the code checks enforce."}
          </p>
          {!ok && !compact && (
            <ul className="mt-3 space-y-1.5">
              {findings.map((f) => (
                <li key={f.key} className="flex gap-2 text-[13px] text-fg">
                  <Badge tone={f.severity === "error" ? "red" : "amber"} className="mt-px">
                    {f.area}
                  </Badge>
                  <span>{f.message}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        {!ok && errors.length > 0 && (
          <Button size="sm" variant="secondary" icon={<Wand2 className="h-3.5 w-3.5" />} onClick={fix}>
            Auto-fix
          </Button>
        )}
      </div>
    </Card>
  );
}

// ---------- Donut chart ----------

const MAX_SLICES = 7; // 8th slot is "Other": categorical hues are never generated past the validated 8

export function sliceBudget(items: BudgetItem[]) {
  const sorted = [...items].filter((b) => b.amount > 0).sort((a, b) => b.amount - a.amount);
  if (sorted.length <= MAX_SLICES + 1) return sorted.map((b, i) => ({ label: b.category, amount: b.amount, color: `var(--series-${i + 1})` }));
  const head = sorted.slice(0, MAX_SLICES).map((b, i) => ({ label: b.category, amount: b.amount, color: `var(--series-${i + 1})` }));
  const rest = sorted.slice(MAX_SLICES).reduce((s, b) => s + b.amount, 0);
  return [...head, { label: `Other (${sorted.length - MAX_SLICES})`, amount: rest, color: "var(--series-8)" }];
}

export function Donut({ items, total, size = 200, label }: { items: BudgetItem[]; total: number; size?: number; label?: string }) {
  const slices = sliceBudget(items);
  const sum = slices.reduce((s, x) => s + x.amount, 0) || 1;
  const [hover, setHover] = useState<number | null>(null);
  const r = 42;
  const C = 2 * Math.PI * r;
  const gap = slices.length > 1 ? 0.9 : 0; // surface gap between segments
  const offsets = slices.map((_, i) => slices.slice(0, i).reduce((a, x) => a + (x.amount / sum) * C, 0));
  const h = hover !== null ? slices[hover] : null;
  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" role="img" aria-label={label ?? "Budget split by category"}>
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--surface-3)" strokeWidth="11" />
        {slices.map((s, i) => {
          const len = (s.amount / sum) * C;
          const dash = Math.max(0.01, len - gap);
          return (
            <circle
              key={s.label}
              cx="50"
              cy="50"
              r={r}
              fill="none"
              stroke={s.color}
              strokeWidth={hover === i ? 13 : 11}
              strokeDasharray={`${dash} ${C - dash}`}
              strokeDashoffset={-offsets[i]}
              className="cursor-pointer transition-[stroke-width] duration-150"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            >
              <title>{`${s.label}: ${inr(s.amount)} (${((s.amount / sum) * 100).toFixed(1)}%)`}</title>
            </circle>
          );
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="max-w-[70%] truncate text-[11px] font-medium text-muted">{h ? h.label : "Total"}</span>
        <span className="text-lg font-semibold tracking-tight text-fg tabular-nums">{inr(h ? h.amount : total)}</span>
        {h && <span className="text-[11px] text-subtle tabular-nums">{((h.amount / sum) * 100).toFixed(1)}%</span>}
      </div>
    </div>
  );
}

export function Legend({ items, guests, max = 8 }: { items: BudgetItem[]; guests: number; max?: number }) {
  const slices = sliceBudget(items).slice(0, max);
  const sum = slices.reduce((s, x) => s + x.amount, 0) || 1;
  return (
    <ul className="space-y-2">
      {slices.map((s) => (
        <li key={s.label} className="flex items-center gap-2.5 text-[13px]">
          <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: s.color }} aria-hidden />
          <span className="min-w-0 flex-1 truncate text-fg">{s.label}</span>
          <span className="text-subtle tabular-nums">{((s.amount / sum) * 100).toFixed(0)}%</span>
          <span className="w-24 text-right font-medium text-fg tabular-nums">{inr(s.amount)}</span>
          <span className="hidden w-20 text-right text-xs text-subtle tabular-nums sm:inline">{inr(s.amount / Math.max(1, guests))}/guest</span>
        </li>
      ))}
    </ul>
  );
}

export function SuccessLine({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-1.5 text-[13px] text-emerald-700 dark:text-emerald-400">
      <CircleCheck className="h-4 w-4" />
      {children}
    </p>
  );
}
