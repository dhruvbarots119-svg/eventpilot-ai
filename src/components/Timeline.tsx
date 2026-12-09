"use client";

import { Brain, CircleCheck, Code, Flame, Hammer, Loader, TriangleAlert, Wrench } from "lucide-react";
import type { AgentId, Issue, Step } from "@/lib/types";
import { Badge, cx, type Tone } from "./ui";

export const AGENTS: Record<AgentId, { name: string; role: string; icon: React.ReactNode; dot: string; tone: Tone }> = {
  mastermind: { name: "Mastermind", role: "Plans & assigns tasks", icon: <Brain className="h-4 w-4" />, dot: "bg-violet-600", tone: "violet" },
  workhorse: { name: "Workhorse", role: "Builds the plan as strict JSON", icon: <Hammer className="h-4 w-4" />, dot: "bg-amber-500", tone: "amber" },
  devil: { name: "Devil’s Advocate", role: "Hunts for mistakes", icon: <Flame className="h-4 w-4" />, dot: "bg-rose-600", tone: "red" },
  code: { name: "Code checks", role: "Deterministic validator", icon: <Code className="h-4 w-4" />, dot: "bg-slate-700 dark:bg-slate-500", tone: "neutral" },
};

const STATUS: Record<Issue["status"], { label: string; tone: Tone; icon?: React.ReactNode }> = {
  open: { label: "Sent back", tone: "amber" },
  fixed: { label: "Fixed", tone: "green", icon: <CircleCheck className="h-3 w-3" /> },
  "auto-fixed": { label: "Auto-fixed", tone: "sky", icon: <Wrench className="h-3 w-3" /> },
  unresolved: { label: "Unresolved", tone: "red", icon: <TriangleAlert className="h-3 w-3" /> },
};

const SOURCE: Record<Issue["source"], { label: string; tone: Tone }> = {
  code: { label: "Code check", tone: "neutral" },
  devil: { label: "Devil’s Advocate", tone: "red" },
  user: { label: "Your request", tone: "brand" },
};

export function IssueRow({ issue }: { issue: Issue }) {
  const s = issue.source === "user" && issue.status === "fixed" ? { ...STATUS.fixed, label: "Applied" } : STATUS[issue.status];
  return (
    <li className="rounded-xl border border-line bg-surface-2/60 p-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge tone={SOURCE[issue.source].tone}>{SOURCE[issue.source].label}</Badge>
        <Badge className="capitalize">{issue.area}</Badge>
        {issue.severity === "warning" && issue.source !== "user" && <Badge>warning</Badge>}
        <Badge tone={s.tone} icon={s.icon} className="ml-auto">
          {s.label}
        </Badge>
      </div>
      <p className="mt-2 text-[13px] leading-relaxed text-fg">{issue.message}</p>
      {issue.fix && (
        <p className="mt-1.5 flex gap-1.5 text-[13px] leading-relaxed text-muted">
          <span className="shrink-0 font-medium text-subtle">Fix →</span>
          <span>{issue.fix}</span>
        </p>
      )}
    </li>
  );
}

export function Timeline({ steps, running, compact }: { steps: Step[]; running?: boolean; compact?: boolean }) {
  return (
    <ol className="relative space-y-5" aria-live="polite" aria-busy={running}>
      {steps.map((step, idx) => {
        const a = AGENTS[step.agent];
        const last = idx === steps.length - 1;
        const secs = step.endedAt ? ((step.endedAt - step.startedAt) / 1000).toFixed(1) + "s" : null;
        return (
          <li key={step.id} className="animate-fade-in relative flex gap-3">
            {!last && <span className="absolute top-9 bottom-[-20px] left-[15px] w-px bg-line" aria-hidden />}
            <div className={cx("relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white ring-4 ring-surface", a.dot)}>
              {step.status === "running" ? <Loader className="h-4 w-4 animate-spin" /> : a.icon}
            </div>
            <div className="min-w-0 flex-1 pt-0.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <Badge tone={a.tone}>{a.name}</Badge>
                {secs && <span className="text-[11px] text-subtle tabular-nums">{secs}</span>}
                {step.status === "error" && <span className="text-[11px] font-medium text-rose-600">failed</span>}
              </div>
              <p className="mt-1.5 text-sm font-semibold text-fg">{step.title}</p>
              {step.summary && <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{step.summary}</p>}

              {!compact && step.tasks && step.tasks.length > 0 && (
                <ul className="mt-2.5 space-y-1.5">
                  {step.tasks.map((t) => (
                    <li key={t.id} className="flex gap-2 text-[13px]">
                      <span className="mt-px shrink-0 rounded bg-surface-2 px-1.5 font-mono text-[11px] font-medium text-muted ring-1 ring-line">{t.id}</span>
                      <span className="text-fg">
                        <span className="font-medium">{t.title}</span>
                        <span className="text-subtle"> · {t.part} → Workhorse</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {step.fixes && step.fixes.length > 0 && (
                <ul className="mt-2.5 space-y-1 text-[13px] text-muted">
                  {step.fixes.map((f) => (
                    <li key={f.issueId} className="flex gap-1.5">
                      <CircleCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                      <span>{f.fix}</span>
                    </li>
                  ))}
                </ul>
              )}

              {step.issues && step.issues.length > 0 && (
                <ul className="mt-2.5 space-y-2">
                  {step.issues.map((i) => (
                    <IssueRow key={i.id} issue={i} />
                  ))}
                </ul>
              )}
            </div>
          </li>
        );
      })}
      {running && steps.length === 0 && (
        <li className="flex items-center gap-2 text-sm text-muted">
          <Loader className="h-4 w-4 animate-spin" /> Starting agents…
        </li>
      )}
    </ol>
  );
}
