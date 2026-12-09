"use client";

import { googleMapsSearchUrl } from "@/lib/export";
import { ArrowRight, CalendarClock, ClipboardList, IndianRupee, Lightbulb, ListTodo, Timer, Users } from "lucide-react";
import { diffDays, formatDate } from "@/lib/dates";
import { logisticsEstimates } from "@/lib/logistics";
import { budgetTotal } from "@/lib/plan";
import type { SavedEvent } from "@/lib/types";
import { Badge, Card, CardHeader, inr, Progress, Stat } from "../ui";
import { Donut, HealthCard, Legend, localToday, type Update } from "./shared";

export function relDue(due: string, today: string) {
  const d = diffDays(today, due);
  if (d < 0) return { text: `Overdue ${-d}d`, tone: "red" as const };
  if (d === 0) return { text: "Due today", tone: "amber" as const };
  if (d <= 7) return { text: `In ${d}d`, tone: "amber" as const };
  return { text: formatDate(due), tone: "neutral" as const };
}

export function Overview({ ev, update, goTo }: { ev: SavedEvent; update: Update; goTo: (tab: "schedule" | "budget" | "checklist" | "log") => void }) {
  const today = localToday();
  const days = diffDays(today, ev.input.eventDate);
  const total = budgetTotal(ev.plan);
  const doneCount = ev.plan.checklist.filter((c) => c.id && ev.done[c.id]).length;
  const pct = (doneCount / Math.max(1, ev.plan.checklist.length)) * 100;
  const upcoming = ev.plan.checklist.filter((c) => !(c.id && ev.done[c.id])).slice(0, 5);
  const dayBlocks = ev.plan.schedule.filter((s) => s.date === ev.input.eventDate);
  const toggle = (id: string) => update((e) => ({ ...e, done: { ...e.done, [id]: !e.done[id] } }));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={<Timer className="h-3.5 w-3.5" />} label="Countdown" value={days > 0 ? `${days} days` : days === 0 ? "Today!" : "Done"} sub={formatDate(ev.input.eventDate)} />
        <Stat icon={<IndianRupee className="h-3.5 w-3.5" />} label="Budget" value={inr(total)} sub={total === ev.input.budget ? "Matches your budget" : `Target ${inr(ev.input.budget)}`} />
        <Stat icon={<Users className="h-3.5 w-3.5" />} label="Per guest" value={inr(total / Math.max(1, ev.input.guests))} sub={`${ev.input.guests.toLocaleString("en-IN")} guests`} />
        <Stat icon={<ListTodo className="h-3.5 w-3.5" />} label="Checklist" value={`${Math.round(pct)}%`} sub={<Progress value={pct} tone="green" label="Checklist progress" />} />
      </div>

      <HealthCard ev={ev} update={update} />

      <div className="grid gap-5 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader title="Budget" icon={<IndianRupee className="h-4 w-4" />} right={<LinkBtn onClick={() => goTo("budget")}>Edit budget</LinkBtn>} />
          <div className="space-y-5 p-6">
            <Donut items={ev.plan.budget} total={total} size={180} />
            <Legend items={ev.plan.budget} guests={ev.input.guests} />
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Up next" subtitle={`${ev.plan.checklist.length - doneCount} open tasks`} icon={<ClipboardList className="h-4 w-4" />} right={<LinkBtn onClick={() => goTo("checklist")}>All tasks</LinkBtn>} />
          {upcoming.length ? (
            <ul className="divide-y divide-line">
              {upcoming.map((c) => {
                const r = relDue(c.due, today);
                return (
                  <li key={c.id}>
                    <label className="flex cursor-pointer items-start gap-3 px-5 py-3 hover:bg-surface-2/60">
                      <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--brand)]" checked={false} onChange={() => c.id && toggle(c.id)} />
                      <span className="min-w-0 flex-1 text-[13px] text-fg">{c.task}</span>
                      <Badge tone={r.tone}>{r.text}</Badge>
                    </label>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="px-5 py-8 text-center text-sm text-muted">All tasks are done 🎉</p>
          )}
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader title="Event-day run of show" subtitle={formatDate(ev.input.eventDate)} icon={<CalendarClock className="h-4 w-4" />} right={<LinkBtn onClick={() => goTo("schedule")}>Full schedule</LinkBtn>} />
          <ol className="p-5">
            {dayBlocks.map((b, i) => (
              <li key={b.id ?? i} className="relative flex gap-4 pb-4 last:pb-0">
                {i < dayBlocks.length - 1 && <span className="absolute top-5 bottom-0 left-[5px] w-px bg-line" aria-hidden />}
                <span className="relative z-10 mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full border-2 border-fg bg-surface" aria-hidden />
                <div className="w-24 shrink-0 text-[13px] text-muted tabular-nums">
                  {b.start}–{b.end}
                </div>
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-fg">{b.title}</p>
                  {b.owner && <p className="text-xs text-subtle">{b.owner}</p>}
                </div>
              </li>
            ))}
          </ol>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title="Logistics estimates"
            subtitle="Rules of thumb for your guest count"
            icon={<Users className="h-4 w-4" />}
            right={
              <a
                href={googleMapsSearchUrl(ev.input.eventType, ev.input.city)}
                target="_blank"
                rel="noopener noreferrer"
                className="focus-ring inline-flex min-h-11 items-center gap-1 rounded-md text-[13px] font-medium text-brand hover:underline"
              >
                Find venues on Google Maps<span className="sr-only"> (opens in a new tab)</span>
              </a>
            }
          />
          <dl className="grid grid-cols-2 gap-px bg-line">
            {logisticsEstimates(ev.input, ev.plan).map((l) => (
              <div key={l.key} className="bg-surface px-4 py-3 last:odd:col-span-2" title={l.basis}>
                <dt className="text-xs text-muted">{l.label}</dt>
                <dd className="mt-0.5 text-base font-semibold text-fg tabular-nums">{l.value}</dd>
                <dd className="text-[11px] leading-tight text-subtle">{l.basis}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>

      {(ev.brief.summary || ev.brief.assumptions.length > 0) && (
        <Card>
          <CardHeader title="Mastermind’s brief" icon={<Lightbulb className="h-4 w-4" />} right={<LinkBtn onClick={() => goTo("log")}>Agent log</LinkBtn>} />
          <div className="space-y-3 p-5">
            <p className="text-sm leading-relaxed text-fg">{ev.brief.summary}</p>
            {ev.brief.assumptions.length > 0 && (
              <ul className="list-disc space-y-1 pl-5 text-[14px] text-muted marker:text-subtle">
                {ev.brief.assumptions.map((a) => (
                  <li key={a}>
                    {a}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}

function LinkBtn({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className="focus-ring inline-flex items-center gap-1 rounded-md text-[13px] font-medium text-brand hover:underline">
      {children}
      <ArrowRight className="h-3.5 w-3.5" />
    </button>
  );
}
