"use client";

import { Bot } from "lucide-react";
import { Timeline } from "../Timeline";
import { Badge, Card, CardHeader, Stat } from "../ui";
import type { SavedEvent } from "@/lib/types";

const when = (t: number) => new Date(t).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function AgentLog({ ev }: { ev: SavedEvent }) {
  const m = ev.meta;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Issues caught" value={m.issuesCaught} sub={m.issuesCaught === 0 ? "Devil's Advocate ran 4 checks (budget sum, dates, guest scaling, essentials): all passed" : "by code checks + Devil's Advocate"} />
        <Stat label="Issues fixed" value={m.issuesFixed} sub={m.issuesCaught === m.issuesFixed ? "Everything resolved" : `${m.issuesCaught - m.issuesFixed} left for you`} />
        <Stat label="Revision rounds" value={m.revisionRounds} sub={m.approved ? "Approved by Devil's Advocate" : "Max 2 rounds reached"} />
        <Stat label="Engine" value={m.mode === "gemini" ? "Gemini" : "Demo"} sub={m.mode === "gemini" ? m.model : "No API key set"} />
      </div>

      {ev.refinements.length > 0 && (
        <Card>
          <CardHeader title="Refinements" subtitle="Changes you asked the agents to make" />
          <ol className="divide-y divide-line">
            {[...ev.refinements].reverse().map((r) => (
              <li key={r.at} className="p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="neutral">You</Badge>
                  <span className="text-[11px] text-subtle">{when(r.at)}</span>
                </div>
                <p className="mt-1.5 text-sm font-medium text-fg">“{r.instruction}”</p>
                <details className="group mt-3">
                  <summary className="focus-ring inline-flex cursor-pointer list-none items-center gap-1 rounded text-[13px] font-medium text-brand">
                    <span className="group-open:hidden">Show agent steps ({r.steps.length})</span>
                    <span className="hidden group-open:inline">Hide agent steps</span>
                  </summary>
                  <div className="mt-4">
                    <Timeline steps={r.steps} />
                  </div>
                </details>
              </li>
            ))}
          </ol>
        </Card>
      )}

      <Card>
        <CardHeader title="Original planning run" subtitle={`${when(ev.createdAt)}${m.durationMs ? ` · ${(m.durationMs / 1000).toFixed(1)}s` : ""}`} icon={<Bot className="h-4 w-4" />} />
        <div className="p-5">
          <Timeline steps={ev.steps} />
        </div>
      </Card>
    </div>
  );
}
