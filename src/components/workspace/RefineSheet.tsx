"use client";

import { RotateCcw, Sparkles, Square } from "lucide-react";
import { useState } from "react";
import { updateEvent } from "@/lib/store";
import type { Plan, SavedEvent } from "@/lib/types";
import { useAgentRun } from "@/lib/use-run";
import { Dialog, useToast } from "../overlays";
import { Timeline } from "../Timeline";
import { Button, Chip, Textarea } from "../ui";
import { localToday } from "./shared";

const SUGGESTIONS = [
  "Move more budget to decor",
  "Cut entertainment and add to food",
  "Make it eco-friendly",
  "Add a photo booth",
  "Add a DJ for the evening",
  "Reduce photography budget",
];

function withoutId<T extends { id?: string }>(row: T): Omit<T, "id"> {
  const copy = { ...row };
  delete copy.id;
  return copy;
}
const stripIds = (p: Plan): Plan => ({ schedule: p.schedule.map(withoutId), budget: p.budget.map(withoutId), checklist: p.checklist.map(withoutId) });

export function RefineSheet({ ev, open, onClose, onDone }: { ev: SavedEvent; open: boolean; onClose: () => void; onDone: () => void }) {
  const [text, setText] = useState("");
  const run = useAgentRun();
  const toast = useToast();
  const isDemo = ev.meta.mode === "demo";

  const submit = async () => {
    const instruction = text.trim();
    if (instruction.length < 3 || run.running) return;
    const out = await run.start("/api/refine", { input: { ...ev.input, today: localToday() }, brief: ev.brief, plan: stripIds(ev.plan), instruction });
    if (!out) return;
    updateEvent(ev.id, (e) => {
      // Keep ticks on tasks that survived the revision (matched by text).
      const doneTasks = new Set(e.plan.checklist.filter((c) => c.id && e.done[c.id]).map((c) => c.task.toLowerCase()));
      const done: Record<string, boolean> = {};
      for (const c of out.result.plan.checklist) if (c.id && doneTasks.has(c.task.toLowerCase())) done[c.id] = true;
      return {
        ...e,
        plan: out.result.plan,
        issues: e.issues,
        meta: { ...e.meta, mode: out.result.meta.mode, model: out.result.meta.model },
        done,
        refinements: [...e.refinements, { at: Date.now(), instruction, steps: out.steps, issues: out.result.issues }],
      };
    });
    const open = out.result.issues.filter((i) => i.status === "unresolved").length;
    toast({ tone: open ? "info" : "success", title: open ? "Plan updated, with notes" : "Plan updated", body: open ? `${open} point${open === 1 ? "" : "s"} could not be fully applied. See the Agent log.` : "Devil's Advocate approved the change." });
    setText("");
    run.reset();
    onDone();
  };

  const close = () => {
    if (run.running) run.cancel();
    run.reset();
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      variant="sheet"
      title="Refine with AI"
      description="Describe a change. Workhorse revises the plan, then Devil's Advocate and the code checks review it again."
      footer={
        run.running ? (
          <Button variant="secondary" icon={<Square className="h-3.5 w-3.5" />} onClick={run.cancel}>
            Stop
          </Button>
        ) : (
          <>
            <Button variant="ghost" onClick={run.error && run.steps.length ? run.reset : close}>
              {run.error && run.steps.length ? "Edit request" : "Cancel"}
            </Button>
            <Button variant="primary" icon={run.error ? <RotateCcw className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />} disabled={text.trim().length < 3} onClick={submit}>
              {run.error ? "Try again" : "Apply change"}
            </Button>
          </>
        )
      }
    >
      {run.steps.length > 0 ? (
        <div className="space-y-4">
          <p className="rounded-lg bg-surface-2 px-3 py-2 text-[13px] text-fg">“{text.trim()}”</p>
          <Timeline steps={run.steps} running={run.running} compact />
          {run.error && <p className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-[13px] text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{run.error}</p>}
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="space-y-4"
        >
          <label htmlFor="refine-text" className="block text-sm font-medium text-fg">
            What should change?
          </label>
          <Textarea
            id="refine-text"
            value={text}
            maxLength={400}
            rows={4}
            placeholder="e.g. Guests drop to 150, shift ₹50,000 from decor to food, and add a sangeet the evening before."
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
            }}
          />
          <div className="flex justify-between text-[11px] text-subtle">
            <span>⌘/Ctrl + Enter to apply</span>
            <span className="tabular-nums">{text.length}/400</span>
          </div>
          <div>
            <p className="text-xs font-medium text-muted">Try one</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <Chip key={s} selected={text === s} onClick={() => setText(s)}>
                  {s}
                </Chip>
              ))}
            </div>
          </div>
          {isDemo && (
            <p className="rounded-lg border border-line bg-surface-2/60 px-3 py-2 text-[12px] leading-relaxed text-muted">
              Demo mode (no Gemini key): understands budget shifts between categories, eco-friendly, DJ, band and photo booth. Anything else is reported as unresolved.
            </p>
          )}
          {run.error && <p className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-[13px] text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{run.error}</p>}
        </form>
      )}
    </Dialog>
  );
}
