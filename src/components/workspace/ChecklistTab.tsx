"use client";

import { Check, ListChecks, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { diffDays, isDate } from "@/lib/dates";
import { uid } from "@/lib/plan";
import type { ChecklistItem, SavedEvent } from "@/lib/types";
import { Badge, Button, Card, CardHeader, cx, EmptyState, IconButton, Input, Progress, Segmented, Select } from "../ui";
import { relDue } from "./Overview";
import { localToday, type Update } from "./shared";

type Filter = "open" | "all" | "done";
type Prio = ChecklistItem["priority"];
const PRIO_TONE = { high: "red", medium: "amber", low: "neutral" } as const;

export function ChecklistTab({ ev, update }: { ev: SavedEvent; update: Update }) {
  const today = localToday();
  const [filter, setFilter] = useState<Filter>("open");
  const [prio, setPrio] = useState<Prio | "any">("any");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const isDone = (c: ChecklistItem) => !!(c.id && ev.done[c.id]);
  const doneCount = ev.plan.checklist.filter(isDone).length;
  const total = ev.plan.checklist.length;

  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const items = [...ev.plan.checklist]
      .filter((c) => (filter === "all" ? true : filter === "done" ? isDone(c) : !isDone(c)))
      .filter((c) => prio === "any" || c.priority === prio)
      .filter((c) => !needle || `${c.task} ${c.category}`.toLowerCase().includes(needle))
      .sort((a, b) => (a.due === b.due ? "hml".indexOf(a.priority[0]) - "hml".indexOf(b.priority[0]) : a.due < b.due ? -1 : 1));
    const g: { key: string; title: string; items: ChecklistItem[] }[] = [
      { key: "overdue", title: "Overdue", items: [] },
      { key: "week", title: "Next 7 days", items: [] },
      { key: "later", title: "Later", items: [] },
      { key: "done", title: "Completed", items: [] },
    ];
    for (const c of items) {
      if (isDone(c)) g[3].items.push(c);
      else {
        const d = diffDays(today, c.due);
        g[d < 0 ? 0 : d <= 7 ? 1 : 2].items.push(c);
      }
    }
    return g.filter((x) => x.items.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ev.plan.checklist, ev.done, filter, prio, q, today]);

  const setList = (fn: (l: ChecklistItem[]) => ChecklistItem[]) => update((e) => ({ ...e, plan: { ...e.plan, checklist: fn(e.plan.checklist) } }));
  const toggle = (id: string) => update((e) => ({ ...e, done: { ...e.done, [id]: !e.done[id] } }));
  const save = (c: ChecklistItem) => {
    setList((l) => (l.some((x) => x.id === c.id) ? l.map((x) => (x.id === c.id ? c : x)) : [...l, c]));
    setEditing(null);
    setAdding(false);
  };
  const remove = (id: string) =>
    update((e) => {
      const done = { ...e.done };
      delete done[id];
      return { ...e, done, plan: { ...e.plan, checklist: e.plan.checklist.filter((x) => x.id !== id) } };
    });

  return (
    <Card>
      <CardHeader
        title="Checklist"
        subtitle={`${doneCount} of ${total} done`}
        icon={<ListChecks className="h-4 w-4" />}
        right={
          <Button size="sm" variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => { setAdding(true); setEditing(null); }}>
            Add task
          </Button>
        }
      />
      <div className="space-y-3 border-b border-line px-5 py-3">
        <Progress value={(doneCount / Math.max(1, total)) * 100} tone="green" label="Checklist progress" />
        <div className="flex flex-wrap items-center gap-2">
          <Segmented<Filter>
            label="Show"
            size="sm"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "open", label: `Open ${total - doneCount}` },
              { value: "done", label: `Done ${doneCount}` },
              { value: "all", label: "All" },
            ]}
          />
          <Select aria-label="Priority" value={prio} onChange={(e) => setPrio(e.target.value as Prio | "any")} className="h-8 w-auto py-0 text-[13px]">
            <option value="any">Any priority</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </Select>
          <div className="relative min-w-40 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-subtle" />
            <Input aria-label="Search tasks" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tasks" className="h-8 pl-8 text-[13px]" />
          </div>
        </div>
      </div>

      {adding && (
        <div className="border-b border-line bg-brand-soft/40 p-4">
          <TaskEditor initial={{ id: uid(), task: "", due: today > ev.input.eventDate ? ev.input.eventDate : today, category: "General", priority: "medium" }} max={ev.input.eventDate} onSave={save} onCancel={() => setAdding(false)} />
        </div>
      )}

      {groups.length === 0 && !adding ? (
        <EmptyState
          icon={<ListChecks className="h-5 w-5" />}
          title={filter === "open" && total > 0 && !q && prio === "any" ? "All done!" : "Nothing here"}
          body={filter === "open" && total > 0 && !q && prio === "any" ? "Every task is checked off. Enjoy the event." : "No tasks match these filters."}
        />
      ) : (
        groups.map((g) => (
          <section key={g.key}>
            <h3 className={cx("border-y border-line bg-surface-2/70 px-5 py-1.5 text-xs font-semibold first:border-t-0", g.key === "overdue" ? "text-rose-600 dark:text-rose-400" : "text-muted")}>
              {g.title} <span className="font-normal text-subtle">· {g.items.length}</span>
            </h3>
            <ul className="divide-y divide-line">
              {g.items.map((c) =>
                editing === c.id ? (
                  <li key={c.id} className="bg-brand-soft/40 p-4">
                    <TaskEditor initial={c} max={ev.input.eventDate} onSave={save} onCancel={() => setEditing(null)} />
                  </li>
                ) : (
                  <li key={c.id} className="group flex items-start gap-3 px-5 py-3">
                    <input type="checkbox" checked={isDone(c)} onChange={() => c.id && toggle(c.id)} aria-label={`Mark "${c.task}" done`} className="mt-0.5 h-4.5 w-4.5 shrink-0 cursor-pointer rounded accent-[var(--color-brand)]" />
                    <div className="min-w-0 flex-1">
                      <p className={cx("text-sm", isDone(c) ? "text-subtle line-through" : "text-fg")}>{c.task}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {!isDone(c) && <Badge tone={relDue(c.due, today).tone}>{relDue(c.due, today).text}</Badge>}
                        <Badge tone={PRIO_TONE[c.priority]}>{c.priority}</Badge>
                        <span className="text-xs text-subtle">{c.category}</span>
                      </div>
                    </div>
                    <div className="flex opacity-70 transition group-hover:opacity-100">
                      <IconButton label={`Edit ${c.task}`} onClick={() => { setEditing(c.id!); setAdding(false); }}>
                        <Pencil className="h-3.5 w-3.5" />
                      </IconButton>
                      <IconButton label={`Delete ${c.task}`} onClick={() => c.id && remove(c.id)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </IconButton>
                    </div>
                  </li>
                ),
              )}
            </ul>
          </section>
        ))
      )}
    </Card>
  );
}

function TaskEditor({ initial, max, onSave, onCancel }: { initial: ChecklistItem; max: string; onSave: (c: ChecklistItem) => void; onCancel: () => void }) {
  const [c, setC] = useState(initial);
  const err = !c.task.trim() ? "Describe the task." : !isDate(c.due) ? "Pick a due date." : c.due > max ? "Due date must be on or before the event." : "";
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!err) onSave({ ...c, task: c.task.trim(), category: c.category.trim() || "General" });
      }}
      className="grid gap-2 sm:grid-cols-[1fr_150px_130px_110px_auto]"
    >
      <Input aria-label="Task" autoFocus value={c.task} placeholder="What needs doing" onChange={(e) => setC({ ...c, task: e.target.value })} className="h-9" />
      <Input aria-label="Due date" type="date" value={c.due} max={max} onChange={(e) => setC({ ...c, due: e.target.value })} className="h-9" />
      <Input aria-label="Category" value={c.category} placeholder="Category" onChange={(e) => setC({ ...c, category: e.target.value })} className="h-9" />
      <Select aria-label="Priority" value={c.priority} onChange={(e) => setC({ ...c, priority: e.target.value as Prio })} className="h-9 py-0">
        <option value="high">High</option>
        <option value="medium">Medium</option>
        <option value="low">Low</option>
      </Select>
      <div className="flex gap-1">
        <Button type="submit" variant="primary" disabled={!!err} icon={<Check className="h-4 w-4" />} aria-label="Save" />
        <Button type="button" variant="ghost" onClick={onCancel} icon={<X className="h-4 w-4" />} aria-label="Cancel" />
      </div>
      {err && c.task && <p className="text-xs text-rose-600 sm:col-span-5 dark:text-rose-400">{err}</p>}
    </form>
  );
}
