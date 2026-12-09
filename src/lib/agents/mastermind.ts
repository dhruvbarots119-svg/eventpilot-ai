/** Mastermind: the lead planner. Breaks the event into tasks and assigns them to Workhorse. */
import { geminiJSON } from "../gemini";
import type { Brief, EventInput } from "../types";
import { briefSchema, context } from "./prompts";

const PARTS = ["schedule", "budget", "checklist"] as const;

/** Normalises a raw Gemini brief into a safe {@link Brief} (never trusts the model's shape). */
export function normalizeBrief(raw: Partial<Brief> | null | undefined): Brief {
  const b = raw ?? {};
  return {
    summary: String(b.summary ?? ""),
    assumptions: Array.isArray(b.assumptions) ? b.assumptions.map(String) : [],
    tasks: (Array.isArray(b.tasks) ? b.tasks : []).map((t, i) => ({
      id: String(t?.id || `T${i + 1}`),
      part: (PARTS as readonly string[]).includes(t?.part) ? t.part : "checklist",
      title: String(t?.title ?? ""),
      instructions: String(t?.instructions ?? ""),
    })),
  };
}

/** Runs the Mastermind agent on Gemini and returns its task brief for Workhorse. */
export async function mastermind(input: EventInput, signal?: AbortSignal): Promise<Brief> {
  const brief = await geminiJSON<Brief>({
    system:
      "You are Mastermind, the lead event planner in a 3-agent team (Mastermind → Workhorse → Devil's Advocate). " +
      "You do not produce the plan yourself. You break the event into concrete tasks and assign each to the Workhorse agent.",
    prompt: `${context(input)}

Break this event into 5-8 tasks covering exactly three deliverables: the schedule (time blocks from today to the event), the budget split by category, and the checklist with due dates.
Each task's "part" is one of schedule | budget | checklist. Give specific instructions: suggested budget percentages per category for this event type in India, key milestones and lead times, and guest-count considerations.
List any assumptions you make.`,
    schema: briefSchema,
    temperature: 0.5,
    signal,
  });
  return normalizeBrief(brief);
}
