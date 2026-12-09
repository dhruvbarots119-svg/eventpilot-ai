"use client";

import { CalendarDays, Download, Link2Off, ListChecks, Users, Wallet } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useSyncExternalStore } from "react";
import { formatDate } from "@/lib/dates";
import { assignIds, budgetTotal } from "@/lib/plan";
import { decodeShare } from "@/lib/share";
import { importEvent, StorageFullError } from "@/lib/store";
import { useToast } from "./overlays";
import { Badge, Button, ButtonLink, Card, CardHeader, EmptyState, inr, Stat } from "./ui";
import { Donut, Legend } from "./workspace/shared";

const subscribe = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};

export function SharedPlan() {
  const hash = useSyncExternalStore(subscribe, () => location.hash, () => null);
  const data = useMemo(() => (hash === null ? undefined : decodeShare(hash)), [hash]);
  const router = useRouter();
  const toast = useToast();

  if (data === undefined)
    return (
      <div className="mx-auto max-w-5xl animate-pulse px-4 py-8 sm:px-6" aria-busy="true">
        <div className="h-8 w-64 rounded bg-surface-3" />
        <div className="mt-6 h-64 rounded-2xl bg-surface-3" />
      </div>
    );
  if (data === null)
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 sm:px-6">
        <Card>
          <EmptyState icon={<Link2Off className="h-5 w-5" />} title="This share link is incomplete" body="The plan is stored inside the link itself. Ask for the full link again; some apps cut long links short." action={<ButtonLink href="/" variant="primary">Make your own plan</ButtonLink>} />
        </Card>
      </div>
    );

  const plan = assignIds(data.plan);
  const total = budgetTotal(plan);
  const save = () => {
    try {
      const ev = importEvent({ ...data, plan, version: 2, steps: [], done: {}, refinements: [], meta: data.meta ?? { mode: "demo", revisionRounds: 0, issuesCaught: 0, issuesFixed: 0, approved: true } });
      toast({ tone: "success", title: "Saved to My events", body: "You can now edit, refine and export it." });
      router.push(`/event/${ev.id}`);
    } catch (e) {
      toast({ tone: "error", title: "Couldn't save", body: e instanceof StorageFullError ? e.message : "Something went wrong." });
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <Badge tone="violet">Shared plan · read-only</Badge>
          <h1 className="mt-2 truncate text-2xl font-semibold tracking-tight text-fg sm:text-3xl">{data.name}</h1>
          <p className="mt-1 text-sm text-muted">{data.brief.summary}</p>
        </div>
        <Button variant="primary" icon={<Download className="h-4 w-4" />} onClick={save}>
          Save to my events
        </Button>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={<CalendarDays className="h-3.5 w-3.5" />} label="Date" value={formatDate(data.input.eventDate)} sub={data.input.city} />
        <Stat icon={<Users className="h-3.5 w-3.5" />} label="Guests" value={data.input.guests.toLocaleString("en-IN")} />
        <Stat icon={<Wallet className="h-3.5 w-3.5" />} label="Budget" value={inr(total)} sub={`${inr(total / Math.max(1, data.input.guests))} per guest`} />
        <Stat icon={<ListChecks className="h-3.5 w-3.5" />} label="Tasks" value={plan.checklist.length} sub={`${plan.schedule.length} schedule blocks`} />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader title="Budget" subtitle={inr(total)} icon={<Wallet className="h-4 w-4" />} />
          <div className="flex flex-col items-center gap-5 p-5">
            <Donut items={plan.budget} total={total} size={180} />
            <div className="w-full">
              <Legend items={plan.budget} guests={data.input.guests} />
            </div>
          </div>
        </Card>
        <Card className="lg:col-span-3">
          <CardHeader title="Schedule" subtitle={`${plan.schedule.length} blocks`} icon={<CalendarDays className="h-4 w-4" />} />
          <ul className="divide-y divide-line">
            {plan.schedule.map((s) => (
              <li key={s.id} className="grid grid-cols-[96px_1fr] gap-3 px-5 py-2.5 sm:grid-cols-[110px_96px_1fr]">
                <span className="text-[13px] text-muted">{formatDate(s.date)}</span>
                <span className="hidden font-mono text-[13px] text-muted tabular-nums sm:block">
                  {s.start}–{s.end}
                </span>
                <span className="min-w-0 text-sm text-fg">
                  {s.title}
                  <span className="block font-mono text-xs text-subtle sm:hidden">
                    {s.start}–{s.end}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card className="mt-5">
        <CardHeader title="Checklist" subtitle={`${plan.checklist.length} tasks`} icon={<ListChecks className="h-4 w-4" />} />
        <ul className="divide-y divide-line">
          {plan.checklist.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5">
              <span className="text-sm text-fg">{c.task}</span>
              <span className="flex items-center gap-1.5">
                <Badge tone={c.priority === "high" ? "red" : c.priority === "medium" ? "amber" : "neutral"}>{c.priority}</Badge>
                <span className="text-xs text-subtle">due {formatDate(c.due)}</span>
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
