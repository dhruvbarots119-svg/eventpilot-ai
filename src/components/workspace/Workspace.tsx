"use client";

import {
  Bot,
  CalendarDays,
  CalendarPlus,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  Link2,
  ListChecks,
  MapPin,
  MoreHorizontal,
  Pencil,
  Printer,
  Sparkles,
  Trash2,
  Users,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { diffDays, formatDate } from "@/lib/dates";
import { budgetCSV, checklistCSV, download, scheduleCSV, slug, toICS } from "@/lib/export";
import { shareUrl } from "@/lib/share";
import { deleteEvent, duplicateEvent, restoreEvent, StorageFullError, updateEvent, useEvent, useHydrated } from "@/lib/store";
import type { SavedEvent } from "@/lib/types";
import { Dialog, Menu, useToast } from "../overlays";
import { Badge, Button, ButtonLink, Card, EmptyState, inr, Tabs } from "../ui";
import { AgentLog } from "./AgentLog";
import { BudgetTab } from "./BudgetTab";
import { ChecklistTab } from "./ChecklistTab";
import { Overview } from "./Overview";
import { RefineSheet } from "./RefineSheet";
import { ScheduleTab } from "./ScheduleTab";
import { localToday, type Update } from "./shared";

type Tab = "overview" | "schedule" | "budget" | "checklist" | "log";
const FOOD = { veg: "Veg", "non-veg": "Non-veg", mixed: "Veg + non-veg", jain: "Jain" } as const;

export function Workspace({ id }: { id: string }) {
  const hydrated = useHydrated();
  const ev = useEvent(id);
  if (!hydrated) return <WorkspaceSkeleton />;
  if (!ev)
    return (
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <Card>
          <EmptyState
            icon={<CalendarDays className="h-5 w-5" />}
            title="Event not found"
            body="Plans are saved in this browser only. It may have been deleted, or saved on another device."
            action={
              <div className="flex gap-2">
                <ButtonLink href="/events">My events</ButtonLink>
                <ButtonLink href="/" variant="primary">
                  New plan
                </ButtonLink>
              </div>
            }
          />
        </Card>
      </div>
    );
  return <Loaded ev={ev} />;
}

function Loaded({ ev }: { ev: SavedEvent }) {
  const [tab, setTab] = useState<Tab>("overview");
  const [refining, setRefining] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const router = useRouter();
  const toast = useToast();

  const update: Update = (fn) => {
    try {
      updateEvent(ev.id, fn);
    } catch (e) {
      toast({ tone: "error", title: "Couldn't save", body: e instanceof StorageFullError ? e.message : "Something went wrong saving your change." });
    }
  };

  const days = diffDays(localToday(), ev.input.eventDate);
  const done = ev.plan.checklist.filter((c) => c.id && ev.done[c.id]).length;
  const base = slug(ev.name) || "event";

  const exportPdf = async () => {
    try {
      const { downloadPdf } = await import("@/lib/pdf");
      await downloadPdf(ev);
    } catch {
      toast({ tone: "error", title: "PDF export failed", body: "Please try again." });
    }
  };
  const copyShare = async () => {
    const url = shareUrl(ev, location.origin);
    try {
      await navigator.clipboard.writeText(url);
      toast({ tone: "success", title: "Share link copied", body: "Anyone with the link can view a read-only copy and save it to their browser." });
    } catch {
      window.prompt("Copy this link", url);
    }
  };
  const remove = () => {
    const snapshot = ev;
    deleteEvent(ev.id);
    router.push("/events");
    toast({ tone: "info", title: `Deleted “${snapshot.name}”`, action: { label: "Undo", onClick: () => restoreEvent(snapshot) } });
  };

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
      <header className="pt-6 pb-4 print:pt-0">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-[13px] text-muted print:hidden">
          <Link href="/events" className="focus-ring rounded hover:text-fg">
            My events
          </Link>
          <ChevronRight className="h-3.5 w-3.5 text-subtle" />
          <span className="truncate text-fg">{ev.name}</span>
        </nav>

        <div className="mt-3 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <EditableName value={ev.name} onChange={(name) => update((e) => ({ ...e, name }))} />
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <Badge tone={days < 0 ? "neutral" : days <= 7 ? "amber" : "brand"}>{days > 1 ? `${days} days to go` : days === 1 ? "Tomorrow" : days === 0 ? "Today" : "Past event"}</Badge>
              <Badge icon={<CalendarDays className="h-3 w-3" />}>
                {formatDate(ev.input.eventDate)}
                {ev.input.startTime ? ` · ${ev.input.startTime}` : ""}
              </Badge>
              <Badge icon={<Users className="h-3 w-3" />}>{ev.input.guests.toLocaleString("en-IN")} guests</Badge>
              <Badge icon={<Wallet className="h-3 w-3" />}>{inr(ev.input.budget)}</Badge>
              {ev.input.city && <Badge icon={<MapPin className="h-3 w-3" />}>{ev.input.city}</Badge>}
              {ev.input.venueSetting && ev.input.venueSetting !== "either" && <Badge>{ev.input.venueSetting === "indoor" ? "Indoor" : "Outdoor"}</Badge>}
              {ev.input.foodPref && <Badge>{FOOD[ev.input.foodPref]}</Badge>}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <Button variant="primary" icon={<Sparkles className="h-4 w-4" />} onClick={() => setRefining(true)}>
              Refine with AI
            </Button>
            <Menu
              label="Export"
              trigger={(p) => (
                <Button {...p} icon={<Download className="h-4 w-4" />}>
                  Export <ChevronDown className="h-3.5 w-3.5 text-subtle" />
                </Button>
              )}
              items={[
                { label: "PDF report", icon: <FileText className="h-4 w-4" />, onSelect: exportPdf },
                { label: "Add to calendar (.ics)", icon: <CalendarPlus className="h-4 w-4" />, hint: "Schedule + task due dates", onSelect: () => download(`${base}.ics`, toICS(ev, { includeTasks: true }), "text/calendar") },
                "separator",
                { label: "Schedule (CSV)", icon: <FileSpreadsheet className="h-4 w-4" />, onSelect: () => download(`${base}-schedule.csv`, scheduleCSV(ev), "text/csv") },
                { label: "Budget (CSV)", icon: <FileSpreadsheet className="h-4 w-4" />, onSelect: () => download(`${base}-budget.csv`, budgetCSV(ev), "text/csv") },
                { label: "Checklist (CSV)", icon: <FileSpreadsheet className="h-4 w-4" />, onSelect: () => download(`${base}-checklist.csv`, checklistCSV(ev), "text/csv") },
                "separator",
                { label: "Print", icon: <Printer className="h-4 w-4" />, onSelect: () => window.print() },
              ]}
            />
            <Button icon={<Link2 className="h-4 w-4" />} onClick={copyShare}>
              Share
            </Button>
            <Menu
              label="More actions"
              trigger={(p) => (
                <Button {...p} aria-label="More actions" icon={<MoreHorizontal className="h-4 w-4" />} />
              )}
              items={[
                {
                  label: "Duplicate",
                  icon: <Copy className="h-4 w-4" />,
                  onSelect: () => {
                    try {
                      const copy = duplicateEvent(ev.id);
                      if (copy) {
                        toast({ tone: "success", title: "Duplicated", body: copy.name });
                        router.push(`/event/${copy.id}`);
                      }
                    } catch (e) {
                      toast({ tone: "error", title: "Couldn't duplicate", body: (e as Error).message });
                    }
                  },
                },
                { label: "Delete event", icon: <Trash2 className="h-4 w-4" />, danger: true, onSelect: () => setConfirmDelete(true) },
              ]}
            />
          </div>
        </div>
      </header>

      <div className="sticky top-14 z-20 -mx-4 mb-5 border-b border-line bg-canvas/85 px-4 backdrop-blur sm:-mx-6 sm:px-6 print:hidden">
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "overview", label: "Overview", icon: <LayoutDashboard className="h-4 w-4" /> },
            { value: "schedule", label: "Schedule", icon: <CalendarDays className="h-4 w-4" />, count: ev.plan.schedule.length },
            { value: "budget", label: "Budget", icon: <Wallet className="h-4 w-4" />, count: ev.plan.budget.length },
            { value: "checklist", label: "Checklist", icon: <ListChecks className="h-4 w-4" />, count: ev.plan.checklist.length - done },
            { value: "log", label: "Agent log", icon: <Bot className="h-4 w-4" /> },
          ]}
        />
      </div>

      <div key={tab} className="animate-fade-in" role="tabpanel">
        {tab === "overview" && <Overview ev={ev} update={update} goTo={setTab} />}
        {tab === "schedule" && <ScheduleTab ev={ev} update={update} />}
        {tab === "budget" && <BudgetTab ev={ev} update={update} />}
        {tab === "checklist" && <ChecklistTab ev={ev} update={update} />}
        {tab === "log" && <AgentLog ev={ev} />}
      </div>

      <RefineSheet ev={ev} open={refining} onClose={() => setRefining(false)} onDone={() => setRefining(false)} />
      <Dialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete this event?"
        description={`“${ev.name}” and its checklist progress will be removed from this browser. You can undo right after.`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
            <Button variant="danger" icon={<Trash2 className="h-4 w-4" />} onClick={remove}>
              Delete
            </Button>
          </>
        }
      />
    </div>
  );
}

function EditableName({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const commit = () => {
    const v = draft.trim().slice(0, 80);
    if (v && v !== value) onChange(v);
    setEditing(false);
  };
  if (editing)
    return (
      <input
        autoFocus
        aria-label="Event name"
        value={draft}
        maxLength={80}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") setEditing(false);
        }}
        className="focus-ring w-full max-w-xl rounded-lg border border-line-strong bg-surface px-2 py-0.5 text-2xl font-semibold tracking-tight text-fg sm:text-3xl"
      />
    );
  return (
    <h1 className="group flex items-center gap-2 text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
      <span className="truncate">{value}</span>
      <button
        aria-label="Rename event"
        onClick={() => {
          setDraft(value);
          setEditing(true);
        }}
        className="focus-ring rounded-md p-1 text-subtle opacity-60 transition group-hover:opacity-100 hover:bg-surface-2 hover:text-fg print:hidden"
      >
        <Pencil className="h-4 w-4" />
      </button>
    </h1>
  );
}

export function WorkspaceSkeleton() {
  return (
    <div className="mx-auto max-w-6xl animate-pulse px-4 py-6 sm:px-6" aria-busy="true" aria-label="Loading event">
      <div className="h-4 w-32 rounded bg-surface-3" />
      <div className="mt-4 h-8 w-72 rounded bg-surface-3" />
      <div className="mt-3 flex gap-2">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-5 w-24 rounded-full bg-surface-3" />
        ))}
      </div>
      <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-24 rounded-xl bg-surface-3" />
        ))}
      </div>
      <div className="mt-5 h-64 rounded-2xl bg-surface-3" />
    </div>
  );
}
