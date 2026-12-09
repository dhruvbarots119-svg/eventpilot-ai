"use client";

import { CalendarDays, CalendarPlus, ChartGantt, Check, List, Pencil, Plus, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { diffDays, formatDate, isDate, isTime, toMinutes } from "@/lib/dates";
import { googleCalendarUrl } from "@/lib/export";
import { uid } from "@/lib/plan";
import type { SavedEvent, ScheduleBlock } from "@/lib/types";
import { Badge, Button, Card, CardHeader, cx, EmptyState, IconButton, Input, Segmented } from "../ui";
import type { Update } from "./shared";

type View = "list" | "show";

export function ScheduleTab({ ev, update }: { ev: SavedEvent; update: Update }) {
  const [view, setView] = useState<View>("list");
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const sorted = useMemo(
    () => [...ev.plan.schedule].sort((a, b) => (a.date === b.date ? toMinutes(a.start) - toMinutes(b.start) : a.date < b.date ? -1 : 1)),
    [ev.plan.schedule],
  );
  const groups = useMemo(() => {
    const m = new Map<string, ScheduleBlock[]>();
    for (const s of sorted) m.set(s.date, [...(m.get(s.date) ?? []), s]);
    return [...m];
  }, [sorted]);

  const setSchedule = (fn: (s: ScheduleBlock[]) => ScheduleBlock[]) => update((e) => ({ ...e, plan: { ...e.plan, schedule: fn(e.plan.schedule) } }));
  const save = (b: ScheduleBlock) => {
    setSchedule((s) => (s.some((x) => x.id === b.id) ? s.map((x) => (x.id === b.id ? b : x)) : [...s, b]));
    setEditing(null);
    setAdding(false);
  };

  return (
    <Card>
      <CardHeader
        title="Schedule"
        subtitle={`${sorted.length} blocks · ${groups.length} days`}
        icon={<CalendarDays className="h-4 w-4" />}
        right={
          <div className="flex items-center gap-2">
            <Segmented<View>
              label="View"
              size="sm"
              value={view}
              onChange={setView}
              options={[
                { value: "list", label: "List", icon: <List className="h-3.5 w-3.5" /> },
                { value: "show", label: "Run of show", icon: <ChartGantt className="h-3.5 w-3.5" /> },
              ]}
            />
            {view === "list" && (
              <Button size="sm" variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => { setAdding(true); setEditing(null); }}>
                Add
              </Button>
            )}
          </div>
        }
      />
      {view === "show" ? (
        <RunOfShow ev={ev} />
      ) : (
        <div>
          {adding && (
            <div className="border-b border-line bg-brand-soft/40 p-4">
              <BlockEditor initial={{ id: uid(), date: ev.input.eventDate, start: "10:00", end: "11:00", title: "", owner: "", notes: "" }} ev={ev} onSave={save} onCancel={() => setAdding(false)} />
            </div>
          )}
          {groups.length === 0 && !adding && <EmptyState icon={<CalendarDays className="h-5 w-5" />} title="No schedule yet" body="Add the first time block." />}
          {groups.map(([date, blocks]) => {
            const d = diffDays(ev.input.eventDate, date);
            return (
              <section key={date}>
                <div className="sticky top-14 z-10 flex items-center gap-2 border-y border-line bg-surface-2/90 px-5 py-2 backdrop-blur first:border-t-0">
                  <span className="text-xs font-semibold text-fg">{formatDate(date)}</span>
                  {d === 0 ? <Badge tone="brand">Event day</Badge> : <span className="text-[11px] text-subtle">T{d} days</span>}
                </div>
                <ul className="divide-y divide-line">
                  {blocks.map((b) =>
                    editing === b.id ? (
                      <li key={b.id} className="bg-brand-soft/40 p-4">
                        <BlockEditor initial={b} ev={ev} onSave={save} onCancel={() => setEditing(null)} />
                      </li>
                    ) : (
                      <li key={b.id} className="group grid grid-cols-[88px_1fr_auto] items-start gap-3 px-5 py-3 sm:grid-cols-[110px_1fr_160px_auto]">
                        <span className="pt-0.5 font-mono text-[13px] text-muted tabular-nums">
                          {b.start}–{b.end}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-fg">{b.title}</p>
                          {b.notes && <p className="text-xs text-subtle">{b.notes}</p>}
                          <p className="text-xs text-muted sm:hidden">{b.owner}</p>
                        </div>
                        <span className="hidden truncate pt-0.5 text-[13px] text-muted sm:block">{b.owner}</span>
                        <div className="flex opacity-70 transition group-hover:opacity-100">
                          <a
                            href={googleCalendarUrl(ev, b)}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Add ${b.title} to Google Calendar (opens in a new tab)`}
                            title="Add to Google Calendar"
                            className="focus-ring inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg"
                          >
                            <CalendarPlus className="h-3.5 w-3.5" />
                          </a>
                          <IconButton label={`Edit ${b.title}`} onClick={() => { setEditing(b.id!); setAdding(false); }}>
                            <Pencil className="h-3.5 w-3.5" />
                          </IconButton>
                          <IconButton label={`Delete ${b.title}`} onClick={() => setSchedule((s) => s.filter((x) => x.id !== b.id))}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </IconButton>
                        </div>
                      </li>
                    ),
                  )}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </Card>
  );
}

function BlockEditor({ initial, ev, onSave, onCancel }: { initial: ScheduleBlock; ev: SavedEvent; onSave: (b: ScheduleBlock) => void; onCancel: () => void }) {
  const [b, setB] = useState(initial);
  const err = !b.title.trim() ? "Add a title." : !isDate(b.date) ? "Pick a date." : !isTime(b.start) || !isTime(b.end) ? "Set both times." : toMinutes(b.end) <= toMinutes(b.start) ? "End must be after start." : b.date > ev.input.eventDate ? "Must be on or before the event date." : "";
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!err) onSave({ ...b, title: b.title.trim(), owner: b.owner.trim(), notes: b.notes.trim() });
      }}
      className="grid gap-2 sm:grid-cols-[140px_100px_100px_1fr_1fr_auto]"
    >
      <Input aria-label="Date" type="date" value={b.date} max={ev.input.eventDate} onChange={(e) => setB({ ...b, date: e.target.value })} className="h-9" />
      <Input aria-label="Start" type="time" value={b.start} onChange={(e) => setB({ ...b, start: e.target.value })} className="h-9" />
      <Input aria-label="End" type="time" value={b.end} onChange={(e) => setB({ ...b, end: e.target.value })} className="h-9" />
      <Input aria-label="Title" autoFocus value={b.title} placeholder="What happens" onChange={(e) => setB({ ...b, title: e.target.value })} className="h-9" />
      <Input aria-label="Owner" value={b.owner} placeholder="Owner" onChange={(e) => setB({ ...b, owner: e.target.value })} className="h-9" />
      <div className="flex gap-1">
        <Button type="submit" size="md" variant="primary" disabled={!!err} icon={<Check className="h-4 w-4" />} aria-label="Save" />
        <Button type="button" size="md" variant="ghost" onClick={onCancel} icon={<X className="h-4 w-4" />} aria-label="Cancel" />
      </div>
      {err && b.title && <p className="text-xs text-rose-600 sm:col-span-6 dark:text-rose-400">{err}</p>}
    </form>
  );
}

const SERIES = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-7)"];

function RunOfShow({ ev }: { ev: SavedEvent }) {
  const day = ev.plan.schedule.filter((s) => s.date === ev.input.eventDate && isTime(s.start) && isTime(s.end)).sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
  const before = ev.plan.schedule.filter((s) => s.date < ev.input.eventDate).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!day.length) return <EmptyState icon={<ChartGantt className="h-5 w-5" />} title="No event-day blocks" body="Add blocks on the event date to see the run of show." />;
  const lo = Math.floor(Math.min(...day.map((b) => toMinutes(b.start))) / 60) * 60;
  const hi = Math.ceil(Math.max(...day.map((b) => toMinutes(b.end))) / 60) * 60;
  const span = Math.max(60, hi - lo);
  const hours = Array.from({ length: span / 60 + 1 }, (_, i) => lo / 60 + i);
  const x = (m: number) => ((m - lo) / span) * 100;

  return (
    <div className="p-5">
      <p className="text-xs font-semibold tracking-wide text-subtle uppercase">Event day · {formatDate(ev.input.eventDate)}</p>
      <div className="mt-3 overflow-x-auto">
        <div className="min-w-[560px]">
          <div className="relative ml-44 h-6 border-b border-line">
            {hours.map((h) => (
              <span key={h} className="absolute -translate-x-1/2 text-[11px] text-subtle tabular-nums" style={{ left: `${x(h * 60)}%` }}>
                {String(h % 24).padStart(2, "0")}:00
              </span>
            ))}
          </div>
          <ul className="relative">
            {day.map((b, i) => (
              <li key={b.id ?? i} className="flex h-10 items-center">
                <span className="w-44 shrink-0 truncate pr-3 text-[13px] text-fg" title={b.title}>
                  {b.title}
                </span>
                <div className="relative h-full flex-1">
                  {hours.map((h) => (
                    <span key={h} className="absolute inset-y-0 w-px bg-line/70" style={{ left: `${x(h * 60)}%` }} aria-hidden />
                  ))}
                  <div
                    className="group absolute top-2 bottom-2 flex items-center rounded-md px-2 text-[11px] font-medium text-white shadow-card"
                    style={{ left: `${x(toMinutes(b.start))}%`, width: `calc(${x(toMinutes(b.end)) - x(toMinutes(b.start))}% - 2px)`, background: SERIES[i % SERIES.length] }}
                    title={`${b.title}: ${b.start}–${b.end}${b.owner ? ` · ${b.owner}` : ""}`}
                  >
                    <span className="truncate tabular-nums">
                      {b.start}–{b.end}
                    </span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {before.length > 0 && (
        <>
          <p className="mt-8 text-xs font-semibold tracking-wide text-subtle uppercase">Lead-up milestones</p>
          <ol className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {before.map((b, i) => (
              <li key={b.id ?? i} className={cx("rounded-xl border border-line bg-surface-2/50 p-3")}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted">{formatDate(b.date)}</span>
                  <Badge>T{diffDays(ev.input.eventDate, b.date)}d</Badge>
                </div>
                <p className="mt-1 text-[13px] font-medium text-fg">{b.title}</p>
                <p className="text-xs text-subtle">
                  {b.start}–{b.end} · {b.owner}
                </p>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}
