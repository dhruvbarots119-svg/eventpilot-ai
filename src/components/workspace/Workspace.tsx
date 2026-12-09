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
  MoreHorizontal,
  Pencil,
  Printer,
  Trash2,
  Wallet,
  RotateCcw,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { diffDays, formatDate } from "@/lib/dates";
import {
  budgetCSV,
  checklistCSV,
  download,
  scheduleCSV,
  slug,
  toICS,
} from "@/lib/export";
import { shareUrl } from "@/lib/share";
import {
  deleteEvent,
  duplicateEvent,
  restoreEvent,
  StorageFullError,
  updateEvent,
  useEvent,
  useHydrated,
} from "@/lib/store";
import type { SavedEvent } from "@/lib/types";
import { Dialog, Menu, useToast } from "../overlays";
import { Button, ButtonLink, Card, EmptyState, inr, Tabs } from "../ui";
import { Overview } from "./Overview";

// Only the Overview ships with the first load; other tabs and the refine sheet load on demand.
const TabSkeleton = () => (
  <div className="h-64 animate-pulse rounded-xl bg-surface-2" aria-hidden />
);
const ScheduleTab = dynamic(
  () => import("./ScheduleTab").then((m) => m.ScheduleTab),
  { loading: TabSkeleton },
);
const BudgetTab = dynamic(
  () => import("./BudgetTab").then((m) => m.BudgetTab),
  { loading: TabSkeleton },
);
const ChecklistTab = dynamic(
  () => import("./ChecklistTab").then((m) => m.ChecklistTab),
  { loading: TabSkeleton },
);
const AgentLog = dynamic(() => import("./AgentLog").then((m) => m.AgentLog), {
  loading: TabSkeleton,
});
const RefineSheet = dynamic(() =>
  import("./RefineSheet").then((m) => m.RefineSheet),
);
import { localToday, type Update } from "./shared";

type Tab = "overview" | "schedule" | "budget" | "checklist" | "log";
const FOOD = {
  veg: "Veg",
  "non-veg": "Non-veg",
  mixed: "Veg + non-veg",
  jain: "Jain",
} as const;

export function Workspace({ id }: { id: string }) {
  const hydrated = useHydrated();
  const ev = useEvent(id);
  if (!hydrated) return <WorkspaceSkeleton />;
  if (!ev)
    return (
      <div className="mx-auto max-w-[1080px] px-4 py-16 sm:px-6">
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
  const headingRef = useRef<HTMLDivElement>(null);
  // Focus management: when results load, move focus to the event heading so screen readers announce it.
  useEffect(() => headingRef.current?.focus(), [ev.id]);

  const update: Update = (fn) => {
    try {
      updateEvent(ev.id, fn);
    } catch (e) {
      toast({
        tone: "error",
        title: "Couldn't save",
        body:
          e instanceof StorageFullError
            ? e.message
            : "Something went wrong saving your change.",
      });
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
      toast({
        tone: "error",
        title: "PDF export failed",
        body: "Please try again.",
      });
    }
  };
  const copyShare = async () => {
    const url = shareUrl(ev, location.origin);
    try {
      await navigator.clipboard.writeText(url);
      toast({
        tone: "success",
        title: "Share link copied",
        body: "Anyone with the link can view a read-only copy and save it to their browser.",
      });
    } catch {
      window.prompt("Copy this link", url);
    }
  };
  const remove = () => {
    const snapshot = ev;
    deleteEvent(ev.id);
    router.push("/events");
    toast({
      tone: "info",
      title: `Deleted “${snapshot.name}”`,
      action: { label: "Undo", onClick: () => restoreEvent(snapshot) },
    });
  };

  return (
    <div className="mx-auto max-w-[1080px] px-4 pb-24 sm:px-6">
      <header className="pt-8 pb-6 print:pt-0">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1 text-[13px] text-muted print:hidden"
        >
          <Link href="/events" className="focus-ring rounded hover:text-fg">
            My events
          </Link>
          <ChevronRight className="h-3.5 w-3.5 text-subtle" aria-hidden />
          <span className="truncate text-fg">{ev.name}</span>
        </nav>

        <div className="mt-3 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 outline-none" ref={headingRef} tabIndex={-1}>
            <EditableName
              value={ev.name}
              onChange={(name) => update((e) => ({ ...e, name }))}
            />
            <p className="mt-2 text-[15px] text-muted tabular-nums">
              <span
                className={
                  days >= 0 && days <= 7
                    ? "font-medium text-[#b25000] dark:text-[#ffb340]"
                    : "font-medium text-fg"
                }
              >
                {days > 1
                  ? `${days} days to go`
                  : days === 1
                    ? "Tomorrow"
                    : days === 0
                      ? "Today"
                      : "Past event"}
              </span>
              {[
                `${formatDate(ev.input.eventDate)}${ev.input.startTime ? `, ${ev.input.startTime}` : ""}`,
                `${ev.input.guests.toLocaleString("en-IN")} guests`,
                inr(ev.input.budget),
                ev.input.city,
                ev.input.venueSetting && ev.input.venueSetting !== "either"
                  ? ev.input.venueSetting === "indoor"
                    ? "Indoor"
                    : "Outdoor"
                  : "",
                ev.input.foodPref ? FOOD[ev.input.foodPref] : "",
              ]
                .filter(Boolean)
                .map((t) => (
                  <span key={t}> · {t}</span>
                ))}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2 lg:flex-nowrap print:hidden">
            <Button variant="primary" onClick={() => setRefining(true)}>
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
                {
                  label: "PDF report",
                  icon: <FileText className="h-4 w-4" />,
                  onSelect: exportPdf,
                },
                {
                  label: "Add to calendar (.ics)",
                  icon: <CalendarPlus className="h-4 w-4" />,
                  hint: "Schedule + task due dates",
                  onSelect: () =>
                    download(
                      `${base}.ics`,
                      toICS(ev, { includeTasks: true }),
                      "text/calendar",
                    ),
                },
                "separator",
                {
                  label: "Schedule (CSV)",
                  icon: <FileSpreadsheet className="h-4 w-4" />,
                  onSelect: () =>
                    download(
                      `${base}-schedule.csv`,
                      scheduleCSV(ev),
                      "text/csv",
                    ),
                },
                {
                  label: "Budget (CSV)",
                  icon: <FileSpreadsheet className="h-4 w-4" />,
                  onSelect: () =>
                    download(`${base}-budget.csv`, budgetCSV(ev), "text/csv"),
                },
                {
                  label: "Checklist (CSV)",
                  icon: <FileSpreadsheet className="h-4 w-4" />,
                  onSelect: () =>
                    download(
                      `${base}-checklist.csv`,
                      checklistCSV(ev),
                      "text/csv",
                    ),
                },
                "separator",
                {
                  label: "Print",
                  icon: <Printer className="h-4 w-4" />,
                  onSelect: () => window.print(),
                },
              ]}
            />
            <Button icon={<Link2 className="h-4 w-4" />} onClick={copyShare}>
              Share
            </Button>
            <ButtonLink href="/" icon={<RotateCcw className="h-4 w-4" />}>
              Start a new plan
            </ButtonLink>
            <Menu
              label="More actions"
              trigger={(p) => (
                <Button
                  {...p}
                  aria-label="More actions"
                  icon={<MoreHorizontal className="h-4 w-4" />}
                />
              )}
              items={[
                {
                  label: "Duplicate",
                  icon: <Copy className="h-4 w-4" />,
                  onSelect: () => {
                    try {
                      const copy = duplicateEvent(ev.id);
                      if (copy) {
                        toast({
                          tone: "success",
                          title: "Duplicated",
                          body: copy.name,
                        });
                        router.push(`/event/${copy.id}`);
                      }
                    } catch (e) {
                      toast({
                        tone: "error",
                        title: "Couldn't duplicate",
                        body: (e as Error).message,
                      });
                    }
                  },
                },
                {
                  label: "Delete event",
                  icon: <Trash2 className="h-4 w-4" />,
                  danger: true,
                  onSelect: () => setConfirmDelete(true),
                },
              ]}
            />
          </div>
        </div>
      </header>

      <div className="frosted sticky top-14 z-20 -mx-4 mb-8 px-4 py-2 sm:-mx-6 sm:px-6 print:hidden">
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          tabs={[
            {
              value: "overview",
              label: "Overview",
              icon: <LayoutDashboard className="h-4 w-4" />,
            },
            {
              value: "schedule",
              label: "Schedule",
              icon: <CalendarDays className="h-4 w-4" />,
              count: ev.plan.schedule.length,
            },
            {
              value: "budget",
              label: "Budget",
              icon: <Wallet className="h-4 w-4" />,
              count: ev.plan.budget.length,
            },
            {
              value: "checklist",
              label: "Checklist",
              icon: <ListChecks className="h-4 w-4" />,
              count: ev.plan.checklist.length - done,
            },
            {
              value: "log",
              label: "Agent log",
              icon: <Bot className="h-4 w-4" />,
            },
          ]}
        />
      </div>

      <div
        key={tab}
        className="animate-fade-in"
        role="tabpanel"
        aria-label={tab}
      >
        {tab === "overview" && (
          <Overview ev={ev} update={update} goTo={setTab} />
        )}
        {tab === "schedule" && <ScheduleTab ev={ev} update={update} />}
        {tab === "budget" && <BudgetTab ev={ev} update={update} />}
        {tab === "checklist" && <ChecklistTab ev={ev} update={update} />}
        {tab === "log" && <AgentLog ev={ev} />}
      </div>

      <RefineSheet
        ev={ev}
        open={refining}
        onClose={() => setRefining(false)}
        onDone={() => setRefining(false)}
      />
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
            <Button
              variant="danger"
              icon={<Trash2 className="h-4 w-4" />}
              onClick={remove}
            >
              Delete
            </Button>
          </>
        }
      />
    </div>
  );
}

function EditableName({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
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
        className="focus-ring t-title w-full max-w-xl rounded-lg border border-line-strong bg-surface px-2 py-0.5 text-fg"
      />
    );
  return (
    <h1 className="group t-title flex items-center gap-2 text-fg">
      <span className="truncate">{value}</span>
      <button
        aria-label="Rename event"
        onClick={() => {
          setDraft(value);
          setEditing(true);
        }}
        className="focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-subtle opacity-60 transition group-hover:opacity-100 hover:bg-surface-2 hover:text-fg focus-visible:opacity-100 print:hidden"
      >
        <Pencil className="h-4 w-4" />
      </button>
    </h1>
  );
}

export function WorkspaceSkeleton() {
  return (
    <div
      className="mx-auto max-w-[1080px] animate-pulse px-4 py-8 sm:px-6"
      aria-busy="true"
      aria-label="Loading event"
    >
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
      <div className="mt-5 h-64 rounded-xl bg-surface-3" />
    </div>
  );
}
