/** Devil's Advocate: the critic. Reviews each draft and sends real problems back to Workhorse. */
import type { Finding } from "../checks";
import { geminiJSON } from "../gemini";
import type { Area, EventInput, Issue, Plan } from "../types";
import { context, reviewSchema } from "./prompts";

/** What Devil's Advocate returns after reviewing a draft. */
export type DevilsAdvocateReview = {
  issues: { area: Area; severity: "error" | "warning"; message: string; suggestion: string }[];
  /** Ids of earlier issues that the latest draft still has. */
  unresolvedIds: string[];
};

const AREAS: Area[] = ["schedule", "budget", "checklist"];

/** Normalises a raw review: max 5 issues, valid enums, and only known prior ids. */
export function normalizeReview(raw: Partial<DevilsAdvocateReview> | null | undefined, prior: Issue[]): DevilsAdvocateReview {
  const priorIds = new Set(prior.map((p) => p.id));
  return {
    issues: (Array.isArray(raw?.issues) ? raw.issues : []).slice(0, 5).map((i) => ({
      area: AREAS.includes(i?.area) ? i.area : "checklist",
      severity: i?.severity === "warning" ? "warning" : "error",
      message: String(i?.message ?? ""),
      suggestion: String(i?.suggestion ?? ""),
    })),
    unresolvedIds: (Array.isArray(raw?.unresolvedIds) ? raw.unresolvedIds : []).map(String).filter((id) => priorIds.has(id)),
  };
}

/** Runs the Devil's Advocate agent on Gemini against the current plan. */
export async function devilsAdvocate(
  input: EventInput,
  plan: Plan,
  codeFindings: Finding[],
  prior: Issue[],
  signal?: AbortSignal,
): Promise<DevilsAdvocateReview> {
  const sum = plan.budget.reduce((s, b) => s + (Number(b.amount) || 0), 0);
  const review = await geminiJSON<DevilsAdvocateReview>({
    system:
      "You are Devil's Advocate, the critic in a 3-agent event planning team. Hunt for real mistakes in the plan: " +
      "budget totals that are off or unrealistic for the guest count, dates in the past or after the event, missing items for the guest count, " +
      "impossible timings (overlaps, unrealistic lead times such as printing invitations the day before, vendor bookings too late, event-day blocks that are too short). " +
      "Report only concrete, fixable problems. Do not nitpick wording. If the plan is good, return an empty issues list.",
    prompt: `${context(input)}

PLAN TO REVIEW:
${JSON.stringify(plan)}

The budget lines currently sum to ₹${sum.toLocaleString("en-IN")}.

The automated code validator already reported these (do NOT repeat them):
${codeFindings.length ? codeFindings.map((f) => `- ${f.message}`).join("\n") : "- nothing"}

${prior.length ? `Earlier issues and client change requests (check whether each is now fixed / fully applied; put the ids of those still NOT done in unresolvedIds):\n${prior.map((i) => `- [${i.id}] ${i.message}`).join("\n")}` : "There are no earlier issues; unresolvedIds must be empty."}

Return at most 5 NEW issues.`,
    schema: reviewSchema,
    temperature: 0.2,
    signal,
  });
  return normalizeReview(review, prior);
}
