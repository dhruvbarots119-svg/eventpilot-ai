/**
 * Workhorse: the executor. Turns Mastermind's brief into a schedule, budget and checklist.
 * The first draft runs three Gemini calls in parallel (one per deliverable) to cut latency;
 * revisions run as one call so the whole plan stays consistent.
 */
import { normalizePlan } from "../checks";
import { geminiJSON, type GSchema } from "../gemini";
import type { Brief, EventInput, Fix, Issue, Plan } from "../types";
import { context, list, planSchema, RULES } from "./prompts";

type Part = "schedule" | "budget" | "checklist";
const SYSTEM =
  "You are Workhorse, the executor in a 3-agent event planning team. You turn Mastermind's tasks into a precise plan as strict JSON. " +
  "Double-check arithmetic: add up the budget amounts before answering.";

const PART_SPEC: Record<Part, string> = {
  schedule: "8-20 schedule blocks: milestones before the event plus a detailed event-day run of show.",
  budget: "5-10 budget categories whose amounts add up to EXACTLY the total budget.",
  checklist: "12-25 checklist items with due dates.",
};

/** Builds a Gemini response schema that only contains one deliverable of the plan. */
export function partSchema(part: Part): GSchema {
  const full = planSchema as Extract<GSchema, { type: "OBJECT" }>;
  return { type: "OBJECT", properties: { [part]: full.properties[part] }, required: [part], propertyOrdering: [part] };
}

/** Normalises Workhorse's `fixes` list from raw model output. */
function normalizeFixes(raw: unknown): Fix[] {
  return (Array.isArray(raw) ? raw : []).map((f) => ({ issueId: String(f?.issueId), fix: String(f?.fix) }));
}

/** Drafts one deliverable (schedule, budget or checklist) for the first plan. */
async function draftPart(input: EventInput, brief: Brief, part: Part, signal?: AbortSignal) {
  const tasks = brief.tasks.filter((t) => t.part === part);
  const lines = (tasks.length ? tasks : brief.tasks).map((t) => `- [${t.id}] (${t.part}) ${t.title}: ${t.instructions}`).join("\n");
  const out = await geminiJSON<Partial<Plan>>({
    system: SYSTEM,
    prompt: `${context(input)}

${RULES}

Mastermind assigned you these tasks:
${lines}

Produce ONLY the ${part}: ${PART_SPEC[part]}`,
    schema: partSchema(part),
    temperature: 0.3,
    signal,
  });
  return out?.[part] ?? [];
}

/**
 * Runs the Workhorse agent. Without `prev` it drafts a new plan (three parallel calls);
 * with `prev` + `issues` it revises the plan and reports one fix per issue id.
 */
export async function workhorse(
  input: EventInput,
  brief: Brief,
  prev?: Plan,
  issues?: Issue[],
  signal?: AbortSignal,
): Promise<{ plan: Plan; fixes: Fix[] }> {
  if (!prev || !issues?.length) {
    const [schedule, budget, checklist] = await Promise.all(
      (["schedule", "budget", "checklist"] as const).map((p, i) =>
        // Stagger starts so three calls do not hit a busy model in the same instant.
        new Promise((r) => setTimeout(r, i * 300)).then(() => draftPart(input, brief, p, signal)),
      ),
    );
    return { plan: normalizePlan({ schedule, budget, checklist } as Plan), fixes: [] };
  }

  const out = await geminiJSON<Plan & { fixes: Fix[] }>({
    system: SYSTEM,
    prompt: `${context(input)}

${RULES}

You previously produced this plan:
${JSON.stringify(prev)}

${list("The client asked for these changes. Apply each one fully, within the hard rules (the total budget stays fixed):", issues.filter((i) => i.source === "user"))}
${list("The Devil's Advocate and the code validator found these issues. Fix EVERY one of them:", issues.filter((i) => i.source !== "user"))}
Keep everything else that was fine.

Return the full corrected plan. In "fixes", add one entry per issue id above describing exactly what you changed.`,
    schema: planSchema,
    temperature: 0.3,
    signal,
  });
  return { plan: normalizePlan(out), fixes: normalizeFixes(out?.fixes) };
}
