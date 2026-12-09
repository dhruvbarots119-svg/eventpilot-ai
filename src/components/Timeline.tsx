"use client";

import { Check, Loader } from "lucide-react";
import type { AgentId, Issue, Step } from "@/lib/types";
import { cx, type Tone } from "./ui";

/** Display names match the brief exactly: Mastermind, Workhorse, Devil's Advocate. */
const AGENTS: Record<AgentId, { name: string; role: string; tone: Tone }> = {
  mastermind: { name: "Mastermind", role: "Plans and assigns tasks", tone: "neutral" },
  workhorse: { name: "Workhorse", role: "Builds the schedule, budget and checklist", tone: "neutral" },
  devil: { name: "Devil’s Advocate", role: "Looks for mistakes", tone: "neutral" },
  code: { name: "Code checks", role: "Verifies the numbers", tone: "neutral" },
};

const STATUS: Record<Issue["status"], { label: string; cls: string }> = {
  open: { label: "Sent back", cls: "text-[#b25000] dark:text-[#ffb340]" },
  fixed: { label: "Fixed", cls: "text-[#248a3d] dark:text-[#30d158]" },
  "auto-fixed": { label: "Fixed by code", cls: "text-[#248a3d] dark:text-[#30d158]" },
  unresolved: { label: "Unresolved", cls: "text-[#d70015] dark:text-[#ff6961]" },
};

const SOURCE: Record<Issue["source"], string> = { code: "Code check", devil: "Devil’s Advocate", user: "Your request" };

/** One issue as a before → after pair: what was wrong, and what Workhorse changed. */
function IssueRow({ issue }: { issue: Issue }) {
  const s = issue.source === "user" && issue.status === "fixed" ? { ...STATUS.fixed, label: "Applied" } : STATUS[issue.status];
  return (
    <li className={cx("border-l-2 py-1 pl-3.5", issue.status === "open" ? "animate-sent-back border-[#ff9f0a]" : issue.status === "unresolved" ? "border-[#ff3b30]" : "border-[#34c759]")}>
      <p className="flex flex-wrap items-baseline gap-x-2 text-[12px] text-subtle">
        <span>{SOURCE[issue.source]}</span>
        <span aria-hidden>·</span>
        <span className="capitalize">{issue.area}</span>
        <span className={cx("ml-auto font-medium", s.cls)}>{s.label}</span>
      </p>
      <p className={cx("mt-0.5 text-[14px] leading-relaxed", issue.fix ? "text-muted" : "text-fg")}>{issue.message}</p>
      {issue.fix && (
        <p className="mt-1 text-[14px] leading-relaxed text-fg">
          <span className="sr-only">Fix: </span>
          <span aria-hidden className="text-subtle">→ </span>
          {issue.fix}
        </p>
      )}
    </li>
  );
}

function StepMarker({ step }: { step: Step }) {
  if (step.status === "running")
    return (
      <span className="relative flex h-6 w-6 items-center justify-center">
        <span className="absolute h-6 w-6 rounded-full bg-brand/20 motion-safe:animate-ping" />
        <span className="h-2.5 w-2.5 rounded-full bg-brand" />
      </span>
    );
  const sentBack = step.issues?.some((i) => i.status === "open");
  return (
    <span className={cx("flex h-6 w-6 items-center justify-center rounded-full", step.status === "error" ? "bg-[#ff3b30] text-white" : sentBack ? "bg-[#ff9f0a] text-white" : "bg-fg text-canvas")}>
      {sentBack ? <span className="text-[13px] leading-none font-semibold">↩</span> : <Check className="h-3.5 w-3.5" strokeWidth={3} />}
    </span>
  );
}

/** The live agent timeline. Announced politely to screen readers as steps arrive. */
export function Timeline({ steps, running, compact }: { steps: Step[]; running?: boolean; compact?: boolean }) {
  return (
    <ol className="relative" aria-live="polite" aria-busy={running} aria-label="Agent timeline">
      {steps.map((step, idx) => {
        const a = AGENTS[step.agent];
        const last = idx === steps.length - 1;
        const secs = step.endedAt ? ((step.endedAt - step.startedAt) / 1000).toFixed(1) + " s" : null;
        const status = step.status === "running" ? "Thinking…" : step.status === "error" ? "Failed" : step.issues?.some((i) => i.status === "open") ? "Sent back" : "Done";
        return (
          <li key={step.id} className="animate-fade-in relative flex gap-4 pb-7 last:pb-0">
            {!last && <span className="absolute top-7 bottom-1 left-[11.5px] w-px bg-line" aria-hidden />}
            <div className="relative z-10 shrink-0 pt-0.5">
              <StepMarker step={step} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-baseline gap-x-2 text-[13px]">
                <span className="font-semibold text-fg">{a.name}</span>
                <span className={cx(step.status === "running" ? "text-brand" : "text-subtle")}>{status}</span>
                {secs && <span className="ml-auto text-subtle tabular-nums">{secs}</span>}
              </p>
              <p className="mt-0.5 text-[15px] leading-snug text-fg">{step.title}</p>
              {step.summary && <p className="mt-1 text-[14px] leading-relaxed text-muted">{step.summary}</p>}

              {!compact && step.tasks && step.tasks.length > 0 && (
                <ul className="mt-3 space-y-1">
                  {step.tasks.map((t) => (
                    <li key={t.id} className="flex gap-2.5 text-[14px]">
                      <span className="w-6 shrink-0 font-mono text-[12px] leading-6 text-subtle">{t.id}</span>
                      <span className="text-fg">
                        {t.title}
                        <span className="text-subtle"> · {t.part}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {step.fixes && step.fixes.length > 0 && (
                <ul className="mt-3 space-y-1 text-[14px] text-muted">
                  {step.fixes.map((f) => (
                    <li key={f.issueId} className="flex gap-2">
                      <Check className="mt-1 h-3.5 w-3.5 shrink-0 text-[#34c759]" aria-hidden />
                      <span>{f.fix}</span>
                    </li>
                  ))}
                </ul>
              )}

              {step.issues && step.issues.length > 0 && (
                <ul className="mt-3 space-y-3">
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
        <li className="flex items-center gap-2 text-[15px] text-muted">
          <Loader className="h-4 w-4 motion-safe:animate-spin" aria-hidden /> Starting the agents…
        </li>
      )}
    </ol>
  );
}
