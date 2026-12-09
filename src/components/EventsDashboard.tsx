"use client";

import { ArrowRight, CalendarDays, Copy, MoreHorizontal, Plus, Search, Trash2, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { diffDays, formatDate } from "@/lib/dates";
import { budgetTotal } from "@/lib/plan";
import { deleteEvent, duplicateEvent, restoreEvent, useEvents, useHydrated } from "@/lib/store";
import type { SavedEvent } from "@/lib/types";
import { Menu, useToast } from "./overlays";
import { Badge, ButtonLink, Card, compactInr, EmptyState, IconButton, Input, Progress, Segmented } from "./ui";
import { localToday } from "./workspace/shared";

type Sort = "upcoming" | "recent";

export function EventsDashboard() {
  const hydrated = useHydrated();
  const events = useEvents();
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("upcoming");
  const today = hydrated ? localToday() : ""; // the date is only known in the browser

  const needle = q.trim().toLowerCase();
  const list = events
    .filter((e) => !needle || `${e.name} ${e.input.eventType} ${e.input.city ?? ""}`.toLowerCase().includes(needle))
    .sort((a, b) => {
      if (sort === "recent") return b.updatedAt - a.updatedAt;
      const pa = a.input.eventDate < today, pb = b.input.eventDate < today;
      if (pa !== pb) return pa ? 1 : -1;
      return pa ? (a.input.eventDate < b.input.eventDate ? 1 : -1) : a.input.eventDate < b.input.eventDate ? -1 : 1;
    });

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">My events</h1>
          <p className="mt-1 text-sm text-muted">Saved in this browser. Nothing is uploaded unless you share a link.</p>
        </div>
        <ButtonLink href="/" variant="primary" icon={<Plus className="h-4 w-4" />}>
          New plan
        </ButtonLink>
      </div>

      {!hydrated ? (
        <div className="mt-8 grid animate-pulse gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-48 rounded-2xl bg-surface-3" />
          ))}
        </div>
      ) : events.length === 0 ? (
        <Card className="mt-8">
          <EmptyState
            icon={<CalendarDays className="h-5 w-5" />}
            title="No events yet"
            body="Describe your event and three AI agents will build a schedule, a ₹ budget that adds up, and a checklist."
            action={
              <ButtonLink href="/" variant="primary" icon={<Plus className="h-4 w-4" />}>
                Plan your first event
              </ButtonLink>
            }
          />
        </Card>
      ) : (
        <>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <div className="relative min-w-48 flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-subtle" />
              <Input aria-label="Search events" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search events" className="pl-9" />
            </div>
            <Segmented<Sort>
              label="Sort"
              value={sort}
              onChange={setSort}
              options={[
                { value: "upcoming", label: "By date" },
                { value: "recent", label: "Recently edited" },
              ]}
            />
            <span className="ml-auto text-[13px] text-subtle">
              {list.length} of {events.length}
            </span>
          </div>
          {list.length === 0 ? (
            <p className="mt-10 text-center text-sm text-muted">No events match “{q}”.</p>
          ) : (
            <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((e) => (
                <EventCard key={e.id} ev={e} today={today} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function EventCard({ ev, today }: { ev: SavedEvent; today: string }) {
  const toast = useToast();
  const days = diffDays(today, ev.input.eventDate);
  const done = ev.plan.checklist.filter((c) => c.id && ev.done[c.id]).length;
  const total = ev.plan.checklist.length;
  const overdue = ev.plan.checklist.filter((c) => !(c.id && ev.done[c.id]) && c.due < today).length;

  return (
    <li className="group relative flex flex-col rounded-2xl border border-line bg-surface p-5 shadow-card transition hover:border-line-strong hover:shadow-pop">
      <div className="flex items-start justify-between gap-3">
        <Badge tone={days < 0 ? "neutral" : days <= 7 ? "amber" : "brand"}>{days > 1 ? `In ${days} days` : days === 1 ? "Tomorrow" : days === 0 ? "Today" : "Past"}</Badge>
        <div className="relative z-10 -mt-1 -mr-2">
          <Menu
            label={`Actions for ${ev.name}`}
            trigger={(p) => (
              <IconButton {...p} label={`Actions for ${ev.name}`}>
                <MoreHorizontal className="h-4 w-4" />
              </IconButton>
            )}
            items={[
              {
                label: "Duplicate",
                icon: <Copy className="h-4 w-4" />,
                onSelect: () => {
                  try {
                    const c = duplicateEvent(ev.id);
                    if (c) toast({ tone: "success", title: "Duplicated", body: c.name });
                  } catch (e) {
                    toast({ tone: "error", title: "Couldn't duplicate", body: (e as Error).message });
                  }
                },
              },
              {
                label: "Delete",
                icon: <Trash2 className="h-4 w-4" />,
                danger: true,
                onSelect: () => {
                  deleteEvent(ev.id);
                  toast({ tone: "info", title: `Deleted “${ev.name}”`, action: { label: "Undo", onClick: () => restoreEvent(ev) } });
                },
              },
            ]}
          />
        </div>
      </div>
      <h2 className="mt-3 truncate text-base font-semibold text-fg">
        <Link href={`/event/${ev.id}`} className="focus-ring rounded after:absolute after:inset-0 after:rounded-2xl">
          {ev.name}
        </Link>
      </h2>
      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
        <span className="inline-flex items-center gap-1">
          <CalendarDays className="h-3.5 w-3.5" /> {formatDate(ev.input.eventDate)}
        </span>
        <span className="inline-flex items-center gap-1">
          <Users className="h-3.5 w-3.5" /> {ev.input.guests.toLocaleString("en-IN")}
        </span>
        <span>{compactInr(budgetTotal(ev.plan))}</span>
      </p>
      <div className="mt-auto pt-5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted">
            {done}/{total} tasks
            {overdue > 0 && days >= 0 && <span className="ml-1.5 font-medium text-rose-600 dark:text-rose-400">· {overdue} overdue</span>}
          </span>
          <ArrowRight className="h-3.5 w-3.5 text-subtle transition group-hover:translate-x-0.5 group-hover:text-brand" />
        </div>
        <div className="mt-2">
          <Progress value={(done / Math.max(1, total)) * 100} tone="green" label={`${ev.name} checklist progress`} />
        </div>
      </div>
    </li>
  );
}
