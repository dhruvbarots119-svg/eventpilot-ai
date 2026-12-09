// The 3-agent loop: Mastermind → Workhorse → Devil's Advocate (+ code checks), max 2 revision rounds.
// Also powers "Refine with AI": a user change request goes to Workhorse, then through the same review loop.

import type { Agents } from "./agents";
import { inr, repairPlan, runCodeChecks } from "./checks";
import { assignIds, sortPlan } from "./plan";
import type { AgentId, Brief, EventInput, Issue, Plan, RunMeta, Step, StreamEvent } from "./types";

export const MAX_REVISIONS = 2;

export type RunContext = {
  agents: Agents;
  mode: RunMeta["mode"];
  model?: string;
  emit: (e: StreamEvent) => void;
  signal?: AbortSignal;
};

export type RefineRequest = { brief: Brief; plan: Plan; instruction: string };

/** Thrown when the client disconnects or cancels a run. */
export class AbortedError extends Error {
  constructor() {
    super("Run cancelled");
  }
}

/** Runs Mastermind → Workhorse → Devil's Advocate (+ code checks) with at most 2 revision rounds, emitting every step. */
export async function runPipeline(input: EventInput, ctx: RunContext, refine?: RefineRequest) {
  const { agents, emit, signal } = ctx;
  const t0 = Date.now();
  const guard = () => {
    if (signal?.aborted) throw new AbortedError();
  };

  let seq = 0;
  const start = (agent: AgentId, title: string, round?: number): Step => {
    guard();
    const step: Step = { id: `s${++seq}`, agent, title, status: "running", round, startedAt: Date.now() };
    emit({ type: "step", step });
    return step;
  };
  const update = (step: Step, patch: Partial<Step> = {}) => {
    Object.assign(step, patch);
    if (patch.status && patch.status !== "running") step.endedAt = Date.now();
    emit({ type: "step", step: { ...step, issues: step.issues?.map((i) => ({ ...i })) } });
  };

  const all: Issue[] = [];
  let pending: Issue[] = []; // issues sent back in the previous revision, awaiting verification
  let pendingStep: Step | undefined;
  let revisions = 0;
  let brief: Brief;
  let plan: Plan;

  if (!refine) {
    // 1. Mastermind
    const m = start("mastermind", "Breaking the event into tasks");
    brief = await agents.mastermind(input);
    update(m, {
      status: "done",
      title: `Planned ${brief.tasks.length} tasks and assigned them to Workhorse`,
      summary: brief.summary,
      tasks: brief.tasks,
      assumptions: brief.assumptions,
    });

    // 2. Workhorse first draft
    const w = start("workhorse", "Drafting schedule, budget and checklist");
    plan = (await agents.workhorse(input, brief)).plan;
    update(w, { status: "done", title: "First draft ready", summary: describe(plan, input) });
  } else {
    // 1'. A change request from the user, routed by Mastermind to Workhorse
    brief = refine.brief;
    const request: Issue = {
      id: "USER-1",
      round: 0,
      source: "user",
      area: guessArea(refine.instruction),
      severity: "error",
      message: refine.instruction,
      status: "open",
    };
    all.push(request);
    const m = start("mastermind", "Routing your change request");
    update(m, { status: "done", title: "Change request sent to Workhorse", summary: `“${refine.instruction}”`, issues: [request] });

    const w = start("workhorse", "Applying your change");
    const out = await agents.workhorse(input, brief, refine.plan, [request]);
    plan = out.plan;
    revisions++;
    request.fix = out.fixes.find((f) => f.issueId === request.id)?.fix ?? "Revised the plan.";
    update(w, { status: "done", title: "Change applied", summary: describe(plan, input), fixes: out.fixes });
    update(m);
    pending = [request];
    pendingStep = m;
  }

  // 3. Review loop
  let approved = false;
  let finalStep: Step | undefined;
  const maxRounds = MAX_REVISIONS + 1;

  for (let round = 1; round <= maxRounds; round++) {
    const final = round === maxRounds;
    const d = start("devil", final ? "Final review" : `Review round ${round}`, round);
    const findings = runCodeChecks(plan, input);
    const priorReviewed = pending.filter((i) => i.source !== "code");

    let review: Awaited<ReturnType<Agents["devilsAdvocate"]>> = { issues: [], unresolvedIds: [] };
    let devilNote = "";
    try {
      review = await agents.devilsAdvocate(input, plan, findings, priorReviewed);
    } catch (e) {
      if (signal?.aborted) throw new AbortedError();
      devilNote = ` (AI review unavailable: ${(e as Error).message.slice(0, 120)}; code checks only)`;
    }
    guard();

    // Verify last round's fixes
    if (pendingStep) {
      const findingKeys = new Set(findings.map((f) => f.key));
      for (const i of pending) {
        const stillThere = i.source === "code" ? findingKeys.has(i.id.split("#")[0]) : review.unresolvedIds.includes(i.id);
        i.status = stillThere ? "unresolved" : "fixed";
      }
      update(pendingStep);
    }

    // New issues for this round
    const fresh: Issue[] = [
      ...findings.map<Issue>((f) => ({ id: `${f.key}#r${round}`, round, source: "code", area: f.area, severity: f.severity, message: f.message, suggestion: f.suggestion, status: "open" })),
      ...pending
        .filter((i) => i.source !== "code" && i.status === "unresolved")
        .map<Issue>((i, n) => ({ ...i, id: `${i.source === "user" ? "USER" : "DA"}-r${round}-u${n + 1}`, round, status: "open", fix: undefined, message: `Still open: ${i.message.replace(/^Still open: /, "")}` })),
      ...review.issues.map<Issue>((i, n) => ({ id: `DA-r${round}-${n + 1}`, round, source: "devil", ...i, status: "open" })),
    ];
    all.push(...fresh);

    if (fresh.length === 0) {
      approved = true;
      update(d, { status: "done", title: final ? "Final review: approved" : `Review round ${round}: approved`, summary: `No issues found. Plan approved.${devilNote}`, issues: [] });
      break;
    }

    if (final || revisions >= MAX_REVISIONS + (refine ? 1 : 0)) {
      finalStep = d;
      for (const i of fresh) i.status = "unresolved";
      update(d, {
        status: "done",
        title: `Final review: ${fresh.length} issue(s) left after ${revisions} revision(s)`,
        summary: `Revision limit reached.${devilNote}`,
        issues: fresh,
      });
      break;
    }

    update(d, {
      status: "done",
      title: `Review round ${round}: caught ${fresh.length} issue(s), sent back to Workhorse`,
      summary: `${fresh.filter((i) => i.source === "code").length} from code checks, ${fresh.filter((i) => i.source !== "code").length} from Devil's Advocate.${devilNote}`,
      issues: fresh,
    });

    // Workhorse revision
    const r = start("workhorse", `Revision ${round}: fixing ${fresh.length} issue(s)`, round);
    const out = await agents.workhorse(input, brief, plan, fresh);
    plan = out.plan;
    revisions++;
    for (const i of fresh) i.fix = out.fixes.find((f) => f.issueId === i.id)?.fix ?? "Revised the plan (no explanation given).";
    update(r, { status: "done", title: `Revision ${round} submitted`, summary: describe(plan, input), fixes: out.fixes });
    update(d);
    pending = fresh;
    pendingStep = d;
  }

  // 4. Code safety net: guarantee the hard rules even if the agents could not.
  const c = start("code", "Final code validation");
  let remaining = runCodeChecks(plan, input).filter((f) => f.severity === "error");
  if (remaining.length) {
    const { plan: repaired, fixes } = repairPlan(plan, input);
    plan = repaired;
    const repairedIssues = remaining.map<Issue>((f) => ({
      id: `${f.key}#final`,
      round: 99,
      source: "code",
      area: f.area,
      severity: f.severity,
      message: f.message,
      status: "auto-fixed",
      fix: fixes[f.key] ?? "Repaired deterministically.",
    }));
    for (const i of all)
      if (i.status === "unresolved" && i.source === "code" && remaining.some((f) => i.id.startsWith(f.key + "#"))) {
        i.status = "auto-fixed";
        i.fix = fixes[i.id.split("#")[0]];
      }
    if (finalStep) update(finalStep);
    remaining = runCodeChecks(plan, input).filter((f) => f.severity === "error");
    update(c, {
      status: remaining.length ? "error" : "done",
      title: remaining.length ? "Code validation still failing" : `Auto-repaired ${repairedIssues.length} issue(s) the agents missed`,
      summary: remaining.length ? remaining.map((f) => f.message).join(" ") : passSummary(plan, input),
      issues: repairedIssues,
    });
  } else {
    update(c, { status: "done", title: "All code checks passed", summary: passSummary(plan, input) });
  }

  plan = assignIds(sortPlan(plan));
  const meta: RunMeta = {
    mode: ctx.mode,
    model: ctx.model,
    revisionRounds: revisions,
    issuesCaught: all.filter((i) => i.source !== "user").length,
    issuesFixed: all.filter((i) => i.source !== "user" && (i.status === "fixed" || i.status === "auto-fixed")).length,
    approved,
    durationMs: Date.now() - t0,
  };
  emit({ type: "result", plan, brief, issues: all, meta });
}

function guessArea(text: string): Issue["area"] {
  if (/budget|₹|rs\.?|cost|spend|cheap|expens|money|amount|decor|cater|food/i.test(text)) return "budget";
  if (/time|schedule|earlier|later|start|end|hour|morning|evening|day/i.test(text)) return "schedule";
  return "checklist";
}

function describe(p: Plan, input: EventInput) {
  const sum = p.budget.reduce((s, b) => s + (Number(b.amount) || 0), 0);
  return `${p.schedule.length} schedule blocks, ${p.budget.length} budget lines totalling ${inr(sum)} (target ${inr(input.budget)}), ${p.checklist.length} checklist items.`;
}

function passSummary(p: Plan, input: EventInput) {
  return `Budget sums to exactly ${inr(input.budget)} · all ${p.schedule.length} blocks and ${p.checklist.length} tasks dated ${input.today} → ${input.eventDate} · no overlapping or reversed time blocks · guest-count items covered.`;
}
