"use client";

import { IndianRupee, Plus, Scale, Trash2 } from "lucide-react";
import { useState } from "react";
import { uid } from "@/lib/plan";
import type { SavedEvent } from "@/lib/types";
import { Badge, Button, Card, CardHeader, cx, IconButton, inr, Input } from "../ui";
import { Donut, SuccessLine, type Update } from "./shared";

export function BudgetTab({ ev, update }: { ev: SavedEvent; update: Update }) {
  const items = ev.plan.budget;
  const total = items.reduce((s, b) => s + (Number.isFinite(b.amount) ? b.amount : 0), 0);
  const diff = ev.input.budget - total; // >0 unallocated, <0 over
  const max = Math.max(1, ...items.map((b) => b.amount));
  const [newCat, setNewCat] = useState("");

  const setBudget = (fn: (b: SavedEvent["plan"]["budget"]) => SavedEvent["plan"]["budget"]) => update((e) => ({ ...e, plan: { ...e.plan, budget: fn(e.plan.budget) } }));
  const setAmount = (id: string, v: string) => setBudget((bs) => bs.map((b) => (b.id === id ? { ...b, amount: Math.max(0, Math.round(Number(v.replace(/[^\d]/g, "")) || 0)) } : b)));
  const setField = (id: string, k: "category" | "notes", v: string) => setBudget((bs) => bs.map((b) => (b.id === id ? { ...b, [k]: v } : b)));

  /** Spread the difference proportionally so the total is exact again (largest-remainder rounding). */
  const balance = () =>
    setBudget((bs) => {
      const sum = bs.reduce((s, b) => s + b.amount, 0);
      if (!sum) return bs;
      const raw = bs.map((b) => (b.amount * ev.input.budget) / sum);
      const fl = raw.map(Math.floor);
      let rest = ev.input.budget - fl.reduce((s, n) => s + n, 0);
      raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0]).forEach(([, i]) => rest-- > 0 && fl[i]++);
      return bs.map((b, i) => ({ ...b, amount: fl[i] }));
    });
  const absorb = (id: string) => setBudget((bs) => bs.map((b) => (b.id === id ? { ...b, amount: Math.max(0, b.amount + diff) } : b)));
  const contingency = items.find((b) => /contingency|buffer|misc/i.test(b.category)) ?? [...items].sort((a, b) => b.amount - a.amount)[0];

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
      <Card>
        <CardHeader
          title="Budget lines"
          subtitle="Edit any amount; the code checks re-run as you type"
          icon={<IndianRupee className="h-4 w-4" />}
          right={<Badge tone={diff === 0 ? "green" : "red"}>{diff === 0 ? "Balanced" : diff > 0 ? `${inr(diff)} unallocated` : `Over by ${inr(-diff)}`}</Badge>}
        />
        {diff !== 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b border-line bg-amber-50/60 px-5 py-3 text-[13px] dark:bg-amber-500/5">
            <span className="mr-auto text-fg">
              Lines total {inr(total)} but your budget is {inr(ev.input.budget)}.
            </span>
            {contingency && (
              <Button size="sm" variant="secondary" onClick={() => absorb(contingency.id!)}>
                {diff > 0 ? "Add" : "Take"} {inr(Math.abs(diff))} {diff > 0 ? "to" : "from"} {contingency.category}
              </Button>
            )}
            <Button size="sm" variant="primary" icon={<Scale className="h-3.5 w-3.5" />} onClick={balance}>
              Rebalance proportionally
            </Button>
          </div>
        )}
        <ul className="divide-y divide-line">
          {items.map((b) => (
            <li key={b.id} className="group grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 px-5 py-3 sm:grid-cols-[minmax(0,1fr)_140px_auto]">
              <div className="min-w-0">
                <input aria-label="Category" value={b.category} onChange={(e) => setField(b.id!, "category", e.target.value)} className="w-full truncate rounded bg-transparent text-sm font-medium text-fg outline-none focus:ring-2 focus:ring-(--ring)" />
                <input aria-label="Notes" value={b.notes} placeholder="Notes" onChange={(e) => setField(b.id!, "notes", e.target.value)} className="w-full truncate rounded bg-transparent text-xs text-subtle outline-none focus:ring-2 focus:ring-(--ring)" />
                <div className="mt-1.5 h-1.5 w-full rounded-full bg-surface-3">
                  <div className="h-1.5 rounded-full bg-brand transition-all" style={{ width: `${(b.amount / max) * 100}%` }} />
                </div>
              </div>
              <div className="relative order-3 col-span-2 sm:order-none sm:col-span-1">
                <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs text-subtle">₹</span>
                <Input aria-label={`${b.category} amount`} inputMode="numeric" value={b.amount.toLocaleString("en-IN")} onChange={(e) => setAmount(b.id!, e.target.value)} className="h-9 pl-6 text-right tabular-nums" />
              </div>
              <div className="flex items-center gap-1">
                <span className="w-12 text-right text-xs text-subtle tabular-nums">{((b.amount / Math.max(1, total)) * 100).toFixed(1)}%</span>
                <IconButton label={`Remove ${b.category}`} onClick={() => setBudget((bs) => bs.filter((x) => x.id !== b.id))} className="opacity-60 group-hover:opacity-100">
                  <Trash2 className="h-4 w-4" />
                </IconButton>
              </div>
            </li>
          ))}
        </ul>
        <form
          className="flex gap-2 border-t border-line px-5 py-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!newCat.trim()) return;
            setBudget((bs) => [...bs, { id: uid(), category: newCat.trim(), amount: 0, notes: "" }]);
            setNewCat("");
          }}
        >
          <Input aria-label="New category" value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="Add a category, e.g. Mehendi artist" className="h-9" />
          <Button type="submit" size="md" icon={<Plus className="h-4 w-4" />} disabled={!newCat.trim()}>
            Add
          </Button>
        </form>
      </Card>

      <div className="space-y-5">
        <Card className="p-5">
          <Donut items={items} total={total} size={220} />
          <div className="mt-4 space-y-1.5 text-[13px]">
            <Row label="Budget" value={inr(ev.input.budget)} />
            <Row label="Allocated" value={inr(total)} />
            <Row label="Per guest" value={inr(total / Math.max(1, ev.input.guests))} />
            <Row label="Largest line" value={items.length ? [...items].sort((a, b) => b.amount - a.amount)[0].category : "None"} />
          </div>
          <div className="mt-4">{diff === 0 ? <SuccessLine>Adds up exactly to your budget</SuccessLine> : <p className={cx("text-[13px] font-medium text-rose-600 dark:text-rose-400")}>Not balanced yet</p>}</div>
        </Card>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted">{label}</span>
      <span className="truncate font-medium text-fg tabular-nums">{value}</span>
    </div>
  );
}
