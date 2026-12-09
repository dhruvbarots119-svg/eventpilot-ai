"use client";

import type { Issue, Step } from "@/lib/types";
import { AGENTS, AlertIcon, CheckIcon, Spinner } from "./ui";

const STATUS: Record<Issue["status"], { label: string; cls: string }> = {
  open: { label: "Sent back", cls: "bg-amber-50 text-amber-800 ring-amber-200" },
  fixed: { label: "Fixed", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  "auto-fixed": { label: "Auto-fixed by code", cls: "bg-sky-50 text-sky-700 ring-sky-200" },
  unresolved: { label: "Unresolved", cls: "bg-rose-50 text-rose-700 ring-rose-200" },
};

function IssueRow({ issue }: { issue: Issue }) {
  const s = STATUS[issue.status];
  return (
    <li className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
        <span className={`rounded-full px-2 py-0.5 ring-1 ${issue.source === "code" ? "bg-slate-100 text-slate-700 ring-slate-300" : "bg-rose-50 text-rose-700 ring-rose-200"}`}>
          {issue.source === "code" ? "Code check" : "Devil's Advocate"}
        </span>
        <span className="rounded-full bg-white px-2 py-0.5 text-slate-600 ring-1 ring-slate-200 capitalize">{issue.area}</span>
        {issue.severity === "warning" && <span className="rounded-full bg-white px-2 py-0.5 text-slate-500 ring-1 ring-slate-200">warning</span>}
        <span className={`ml-auto inline-flex items-center gap-1 rounded-full px-2 py-0.5 ring-1 ${s.cls}`}>
          {issue.status === "fixed" || issue.status === "auto-fixed" ? <CheckIcon className="h-3 w-3" /> : issue.status === "unresolved" ? <AlertIcon className="h-3 w-3" /> : null}
          {s.label}
        </span>
      </div>
      <p className="mt-2 text-sm text-slate-800">{issue.message}</p>
      {issue.fix && (
        <p className="mt-1.5 flex gap-1.5 text-sm text-slate-600">
          <span className="shrink-0 font-medium text-slate-500">Fix →</span>
          <span>{issue.fix}</span>
        </p>
      )}
    </li>
  );
}

export function Timeline({ steps, running }: { steps: Step[]; running: boolean }) {
  return (
    <ol className="relative space-y-4" aria-live="polite">
      {steps.map((step, idx) => {
        const a = AGENTS[step.agent];
        const last = idx === steps.length - 1;
        const secs = step.endedAt ? ((step.endedAt - step.startedAt) / 1000).toFixed(1) + "s" : null;
        return (
          <li key={step.id} className="relative flex gap-3 animate-[fadeIn_.3s_ease-out]">
            {!last && <span className="absolute left-[17px] top-10 bottom-[-16px] w-px bg-slate-200" aria-hidden />}
            <div className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${a.dot} ring-4 ring-white`}>
              {step.status === "running" ? <Spinner className="h-4 w-4" /> : a.initials}
            </div>
            <div className="min-w-0 flex-1 pb-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${a.chip}`}>{a.name}</span>
                {secs && <span className="text-[11px] text-slate-400">{secs}</span>}
                {step.status === "error" && <span className="text-[11px] font-medium text-rose-600">failed</span>}
              </div>
              <p className="mt-1 text-sm font-semibold text-slate-900">{step.title}</p>
              {step.summary && <p className="mt-0.5 text-sm text-slate-600">{step.summary}</p>}

              {step.tasks && step.tasks.length > 0 && (
                <ul className="mt-2 space-y-1.5">
                  {step.tasks.map((t) => (
                    <li key={t.id} className="flex gap-2 text-sm">
                      <span className="mt-0.5 shrink-0 rounded bg-slate-100 px-1.5 text-[11px] font-semibold text-slate-600">{t.id}</span>
                      <span className="text-slate-700">
                        <span className="font-medium">{t.title}</span>
                        <span className="text-slate-400"> · {t.part} → Workhorse</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {step.fixes && step.fixes.length > 0 && (
                <ul className="mt-2 space-y-1 text-sm text-slate-600">
                  {step.fixes.map((f) => (
                    <li key={f.issueId} className="flex gap-1.5">
                      <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                      <span>{f.fix}</span>
                    </li>
                  ))}
                </ul>
              )}

              {step.issues && step.issues.length > 0 && (
                <ul className="mt-2 space-y-2">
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
        <li className="flex items-center gap-2 text-sm text-slate-500">
          <Spinner /> Starting agents…
        </li>
      )}
    </ol>
  );
}
