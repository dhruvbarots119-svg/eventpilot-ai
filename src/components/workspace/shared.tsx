"use client";

import { CircleCheck, Wand2 } from "lucide-react";
import { useMemo, useState } from "react";
import { repairPlan, runCodeChecks, type Finding } from "@/lib/checks";
import { assignIds } from "@/lib/plan";
import type { BudgetItem, SavedEvent } from "@/lib/types";
import { Badge, Button, Card, cx, inr } from "../ui";

export type Update = (fn: (e: SavedEvent) => SavedEvent) => void;

export const localToday = () => new Date().toLocaleDateString("en-CA");

/** Code checks against the plan, using the date the plan was made as "today" (overdue tasks are not plan errors). */
function usePlanHealth(ev: SavedEvent): Finding[] {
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
    <Card className={cx("overflow-hidden", !ok && "border-[#ff9f0a]/50")}>
      <div className="flex items-start gap-3 px-6 py-5">
        <span className={cx("mt-1.5 h-2 w-2 shrink-0 rounded-full", ok ? "bg-[#34c759]" : errors.length ? "bg-[#ff3b30]" : "bg-[#ff9f0a]")} aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold text-fg">{ok ? "Plan health: all checks pass" : `Plan health: ${findings.length} issue${findings.length === 1 ? "" : "s"}`}</p>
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

function sliceBudget(items: BudgetItem[]) {
  const sorted = [...items].filter((b) => b.amount > 0).sort((a, b) => b.amount - a.amount);
  if (sorted.length <= MAX_SLICES + 1) return sorted.map((b, i) => ({ label: b.category, amount: b.amount, color: `var(--series-${i + 1})` }));
  const head = sorted.slice(0, MAX_SLICES).map((b, i) => ({ label: b.category, amount: b.amount, color: `var(--series-${i + 1})` }));
  const rest = sorted.slice(MAX_SLICES).reduce((s, b) => s + b.amount, 0);
  return [...head, { label: `Other (${sorted.length - MAX_SLICES})`, amount: rest, color: "var(--series-8)" }];
}

/**
 * Budget split as a horizontal stacked bar. The bar is decorative for screen readers;
 * the same numbers are always available as a real table (visible Legend, or the sr-only table here).
 */
export function Donut({ items, total, label }: { items: BudgetItem[]; total: number; size?: number; label?: string }) {
  const slices = sliceBudget(items);
  const sum = slices.reduce((s, x) => s + x.amount, 0) || 1;
  const [hover, setHover] = useState<number | null>(null);
  const h = hover !== null ? slices[hover] : null;
  return (
    <figure className="w-full">
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="text-[13px] text-muted">{h ? h.label : (label ?? "Total budget")}</span>
        <span className="text-[22px] font-semibold tracking-[-0.02em] text-fg tabular-nums">
          {inr(h ? h.amount : total)}
          {h && <span className="ml-2 text-[13px] font-normal text-subtle">{((h.amount / sum) * 100).toFixed(1)}%</span>}
        </span>
      </figcaption>
      <div className="mt-3 flex h-3 w-full gap-[2px] overflow-hidden rounded-full bg-surface-3" aria-hidden>
        {slices.map((s, i) => (
          <div
            key={s.label}
            title={`${s.label}: ${inr(s.amount)}`}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
            className={cx("h-full transition-opacity duration-150", hover !== null && hover !== i && "opacity-40")}
            style={{ width: `${(s.amount / sum) * 100}%`, background: s.color }}
          />
        ))}
      </div>
      <table className="sr-only">
        <caption>Budget split by category</caption>
        <thead>
          <tr>
            <th scope="col">Category</th>
            <th scope="col">Amount</th>
            <th scope="col">Share</th>
          </tr>
        </thead>
        <tbody>
          {slices.map((s) => (
            <tr key={s.label}>
              <th scope="row">{s.label}</th>
              <td>{inr(s.amount)}</td>
              <td>{((s.amount / sum) * 100).toFixed(1)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** Budget legend as a real data table: category, share, amount, per guest. */
export function Legend({ items, guests, max = 8 }: { items: BudgetItem[]; guests: number; max?: number }) {
  const slices = sliceBudget(items).slice(0, max);
  const sum = slices.reduce((s, x) => s + x.amount, 0) || 1;
  return (
    <table className="w-full text-[14px]">
      <caption className="sr-only">Budget by category</caption>
      <thead className="sr-only">
        <tr>
          <th scope="col">Category</th>
          <th scope="col">Share</th>
          <th scope="col">Amount</th>
          <th scope="col">Per guest</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {slices.map((s) => (
          <tr key={s.label}>
            <th scope="row" className="py-2 text-left font-normal text-fg">
              <span className="mr-2.5 inline-block h-2 w-2 rounded-full align-middle" style={{ background: s.color }} aria-hidden />
              {s.label}
            </th>
            <td className="py-2 pl-3 text-right text-subtle tabular-nums">{((s.amount / sum) * 100).toFixed(0)}%</td>
            <td className="py-2 pl-3 text-right font-medium text-fg tabular-nums">{inr(s.amount)}</td>
            <td className="hidden py-2 pl-3 text-right text-[13px] text-subtle tabular-nums sm:table-cell">{inr(s.amount / Math.max(1, guests))}/guest</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function SuccessLine({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-1.5 text-[13px] text-[#248a3d] dark:text-[#30d158]">
      <CircleCheck className="h-4 w-4" />
      {children}
    </p>
  );
}
