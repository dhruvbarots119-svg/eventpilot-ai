"use client";

import { Fragment, useMemo, useState } from "react";
import { formatDate } from "@/lib/dates";
import type { Plan } from "@/lib/types";
import { CheckIcon, inr } from "./ui";

export function ScheduleTable({ plan }: { plan: Plan }) {
  const groups = useMemo(() => {
    const m = new Map<string, Plan["schedule"]>();
    for (const s of plan.schedule) m.set(s.date, [...(m.get(s.date) ?? []), s]);
    return [...m];
  }, [plan]);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-5 py-2.5 font-medium">Time</th>
            <th className="px-3 py-2.5 font-medium">Activity</th>
            <th className="px-5 py-2.5 font-medium">Owner</th>
          </tr>
        </thead>
        <tbody>
          {groups.map(([date, blocks]) => (
            <Fragment key={date}>
              <tr className="border-t border-slate-200 bg-indigo-50/50">
                <td colSpan={3} className="px-5 py-2 text-xs font-semibold text-indigo-900">
                  {formatDate(date)}
                </td>
              </tr>
              {blocks.map((b, i) => (
                <tr key={i} className="border-t border-slate-100 align-top">
                  <td className="whitespace-nowrap px-5 py-2.5 font-mono text-[13px] tabular-nums text-slate-700">
                    {b.start}–{b.end}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="font-medium text-slate-900">{b.title}</div>
                    {b.notes && <div className="text-xs text-slate-500">{b.notes}</div>}
                  </td>
                  <td className="px-5 py-2.5 text-slate-600">{b.owner}</td>
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}


export function BudgetChart({ plan, budget }: { plan: Plan; budget: number }) {
  const items = [...plan.budget].sort((a, b) => b.amount - a.amount);
  const max = Math.max(1, ...items.map((i) => i.amount));
  const total = items.reduce((s, b) => s + b.amount, 0);
  const [hover, setHover] = useState<number | null>(null);
  return (
    <div className="px-5 py-4">
      <ul className="space-y-3" role="list">
        {items.map((b, i) => {
          const pct = (b.amount / Math.max(1, total)) * 100;
          return (
            <li
              key={b.category}
              className="group relative"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              tabIndex={0}
            >
              <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                <span className="truncate font-medium text-slate-800">{b.category}</span>
                <span className="shrink-0 tabular-nums text-slate-900">
                  {inr(b.amount)} <span className="text-slate-400">· {pct.toFixed(1)}%</span>
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-100">
                <div
                  className={`h-2.5 rounded-full transition-all duration-500 ${hover === i ? "bg-indigo-700" : "bg-indigo-500"}`}
                  style={{ width: `${Math.max(1.5, (b.amount / max) * 100)}%` }}
                />
              </div>
              {hover === i && b.notes && (
                <div className="pointer-events-none absolute right-0 top-full z-10 mt-1 max-w-xs rounded-lg bg-slate-900 px-3 py-2 text-xs text-white shadow-lg">
                  <div className="font-semibold">{b.category}</div>
                  <div className="tabular-nums">{inr(b.amount)} ({pct.toFixed(1)}% of total)</div>
                  <div className="mt-0.5 text-slate-300">{b.notes}</div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <div
        className={`mt-5 flex items-center justify-between rounded-xl px-4 py-3 text-sm ${total === budget ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}
      >
        <span className="flex items-center gap-1.5 font-medium">
          {total === budget && <CheckIcon />}
          {total === budget ? "Adds up exactly to your budget" : "Does not match the budget"}
        </span>
        <span className="font-semibold tabular-nums">{inr(total)}</span>
      </div>
    </div>
  );
}

export function Checklist({ plan, storageKey }: { plan: Plan; storageKey: string }) {
  // Rendered only in the browser after a run, and keyed by storageKey, so a lazy read is safe.
  const [done, setDone] = useState<Record<number, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) || "{}");
    } catch {
      return {};
    }
  });
  const toggle = (i: number) => {
    const next = { ...done, [i]: !done[i] };
    setDone(next);
    localStorage.setItem(storageKey, JSON.stringify(next));
  };
  const count = plan.checklist.filter((_, i) => done[i]).length;
  const prCls = { high: "bg-rose-50 text-rose-700 ring-rose-200", medium: "bg-amber-50 text-amber-800 ring-amber-200", low: "bg-slate-50 text-slate-600 ring-slate-200" };
  return (
    <div>
      <div className="px-5 pt-4">
        <div className="flex justify-between text-xs text-slate-500">
          <span>
            {count} of {plan.checklist.length} done
          </span>
          <span>{Math.round((count / Math.max(1, plan.checklist.length)) * 100)}%</span>
        </div>
        <div className="mt-1.5 h-1.5 rounded-full bg-slate-100">
          <div className="h-1.5 rounded-full bg-emerald-500 transition-all" style={{ width: `${(count / Math.max(1, plan.checklist.length)) * 100}%` }} />
        </div>
      </div>
      <ul className="divide-y divide-slate-100 px-2 py-2">
        {plan.checklist.map((c, i) => (
          <li key={i}>
            <label className="flex cursor-pointer items-start gap-3 rounded-xl px-3 py-2.5 hover:bg-slate-50">
              <input type="checkbox" checked={!!done[i]} onChange={() => toggle(i)} className="mt-0.5 h-4.5 w-4.5 shrink-0 accent-emerald-600" />
              <span className="min-w-0 flex-1">
                <span className={`block text-sm ${done[i] ? "text-slate-400 line-through" : "text-slate-900"}`}>{c.task}</span>
                <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="rounded-full bg-indigo-50 px-2 py-0.5 font-medium text-indigo-700 ring-1 ring-indigo-200">Due {formatDate(c.due)}</span>
                  {c.category && <span className="text-slate-500">{c.category}</span>}
                  <span className={`rounded-full px-2 py-0.5 ring-1 ${prCls[c.priority]}`}>{c.priority}</span>
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
