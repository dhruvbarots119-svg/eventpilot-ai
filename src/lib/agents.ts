import { daysUntil, GUEST_REQUIREMENTS, normalizePlan, type Finding } from "./checks";
import { geminiJSON, type GSchema } from "./gemini";
import type { Area, Brief, EventInput, Fix, Issue, Plan } from "./types";

export type DevilReview = {
  issues: { area: Area; severity: "error" | "warning"; message: string; suggestion: string }[];
  unresolvedIds: string[]; // ids of earlier issues that the latest draft still has
};

export interface Agents {
  mastermind(input: EventInput): Promise<Brief>;
  workhorse(input: EventInput, brief: Brief, prev?: Plan, issues?: Issue[]): Promise<{ plan: Plan; fixes: Fix[] }>;
  devil(input: EventInput, plan: Plan, codeFindings: Finding[], prior: Issue[]): Promise<DevilReview>;
}

// ---------- Shared prompt context ----------

const FOOD_LABEL = { veg: "pure vegetarian (no meat, fish or eggs)", "non-veg": "non-vegetarian menu allowed", mixed: "mixed veg and non-veg", jain: "Jain (vegetarian, no onion, garlic or root vegetables)" } as const;

function context(input: EventInput) {
  const reqs = GUEST_REQUIREMENTS.filter((r) => input.guests >= r.minGuests).map((r) => r.label);
  return [
    `Event type: ${input.eventType}`,
    `Today's date: ${input.today}`,
    `Event date: ${input.eventDate} (${daysUntil(input)} days from today)`,
    `Total budget: ₹${input.budget.toLocaleString("en-IN")} (Indian Rupees, whole rupees)`,
    `Number of guests: ${input.guests}`,
    `City: ${input.city || "not specified"}, India (use local vendors, customs and prices in ₹).`,
    input.startTime ? `Guests arrive at ${input.startTime} on the event day; build the run of show around that.` : "",
    input.venueSetting && input.venueSetting !== "either" ? `Venue setting: ${input.venueSetting}${input.venueSetting === "outdoor" ? " (needs a weather backup)" : ""}.` : "",
    input.foodPref ? `Food preference: ${FOOD_LABEL[input.foodPref]}.` : "",
    input.priorities?.length ? `Client priorities (give these a larger share of the budget): ${input.priorities.join(", ")}.` : "",
    input.notes ? `Client notes: """${input.notes.replace(/"""/g, "'")}"""` : "",
    `Must-have items for this guest count: ${reqs.join(", ")}.`,
  ]
    .filter(Boolean)
    .join("\n");
}

const RULES = `HARD RULES (a code validator will reject the plan if any is broken):
- Budget: whole-rupee integers; the amounts MUST add up to EXACTLY the total budget. Include a catering/food line.
- Schedule: every block has date YYYY-MM-DD, start/end HH:MM (24h), end after start, no overlapping blocks on the same date.
  Dates must be between today and the event date inclusive, and the event date must contain the event-day run of show.
- Checklist: due dates YYYY-MM-DD between today and the event date inclusive. Cover every must-have item for the guest count.
- Be realistic about lead times: if there are few days left, compress tasks instead of using past dates.`;

function list(title: string, items: Issue[]) {
  if (!items.length) return "";
  return `${title}\n${items.map((i) => `- [${i.id}] (${i.area}${i.source === "user" ? "" : `, ${i.severity}`}) ${i.message}${i.suggestion ? ` Suggestion: ${i.suggestion}` : ""}`).join("\n")}\n`;
}

// ---------- Schemas ----------

const S = (description?: string): GSchema => ({ type: "STRING", ...(description ? { description } : {}) });

const briefSchema: GSchema = {
  type: "OBJECT",
  properties: {
    summary: S("One-paragraph plan of attack"),
    assumptions: { type: "ARRAY", items: S() },
    tasks: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          id: S("Short id like T1"),
          part: { type: "STRING", enum: ["schedule", "budget", "checklist"] },
          title: S(),
          instructions: S("Concrete instructions for the Workhorse agent"),
        },
        required: ["id", "part", "title", "instructions"],
        propertyOrdering: ["id", "part", "title", "instructions"],
      },
    },
  },
  required: ["summary", "assumptions", "tasks"],
  propertyOrdering: ["summary", "assumptions", "tasks"],
};

const planSchema: GSchema = {
  type: "OBJECT",
  properties: {
    schedule: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { date: S("YYYY-MM-DD"), start: S("HH:MM"), end: S("HH:MM"), title: S(), owner: S(), notes: S() },
        required: ["date", "start", "end", "title", "owner", "notes"],
        propertyOrdering: ["date", "start", "end", "title", "owner", "notes"],
      },
    },
    budget: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { category: S(), amount: { type: "INTEGER", description: "Whole rupees" }, notes: S() },
        required: ["category", "amount", "notes"],
        propertyOrdering: ["category", "amount", "notes"],
      },
    },
    checklist: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          task: S(),
          due: S("YYYY-MM-DD"),
          category: S(),
          priority: { type: "STRING", enum: ["high", "medium", "low"] },
        },
        required: ["task", "due", "category", "priority"],
        propertyOrdering: ["task", "due", "category", "priority"],
      },
    },
    fixes: {
      type: "ARRAY",
      description: "One entry per issue you were asked to fix",
      items: {
        type: "OBJECT",
        properties: { issueId: S(), fix: S("What you changed") },
        required: ["issueId", "fix"],
        propertyOrdering: ["issueId", "fix"],
      },
    },
  },
  required: ["schedule", "budget", "checklist", "fixes"],
  propertyOrdering: ["schedule", "budget", "checklist", "fixes"],
};

const reviewSchema: GSchema = {
  type: "OBJECT",
  properties: {
    issues: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          area: { type: "STRING", enum: ["schedule", "budget", "checklist"] },
          severity: { type: "STRING", enum: ["error", "warning"] },
          message: S("The concrete problem"),
          suggestion: S("How to fix it"),
        },
        required: ["area", "severity", "message", "suggestion"],
        propertyOrdering: ["area", "severity", "message", "suggestion"],
      },
    },
    unresolvedIds: { type: "ARRAY", items: S(), description: "Ids of previously raised issues that are still NOT fixed" },
  },
  required: ["issues", "unresolvedIds"],
  propertyOrdering: ["issues", "unresolvedIds"],
};

// ---------- Gemini-backed agents ----------

export function geminiAgents(signal?: AbortSignal): Agents {
  return {
  async mastermind(input) {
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
    return {
      summary: String(brief.summary ?? ""),
      assumptions: Array.isArray(brief.assumptions) ? brief.assumptions.map(String) : [],
      tasks: (Array.isArray(brief.tasks) ? brief.tasks : []).map((t, i) => ({
        id: String(t.id || `T${i + 1}`),
        part: (["schedule", "budget", "checklist"].includes(t.part) ? t.part : "checklist") as Brief["tasks"][number]["part"],
        title: String(t.title ?? ""),
        instructions: String(t.instructions ?? ""),
      })),
    };
  },

  async workhorse(input, brief, prev, issues) {
    const tasks = brief.tasks.map((t) => `- [${t.id}] (${t.part}) ${t.title}: ${t.instructions}`).join("\n");
    const revising = prev && issues?.length;
    const prompt = revising
      ? `${context(input)}

${RULES}

You previously produced this plan:
${JSON.stringify(prev)}

${list("The client asked for these changes. Apply each one fully, within the hard rules (the total budget stays fixed):", issues!.filter((i) => i.source === "user"))}
${list("The Devil's Advocate and the code validator found these issues. Fix EVERY one of them:", issues!.filter((i) => i.source !== "user"))}
Keep everything else that was fine.

Return the full corrected plan. In "fixes", add one entry per issue id above describing exactly what you changed.`
      : `${context(input)}

${RULES}

Mastermind assigned you these tasks:
${tasks}

Produce the full plan: 8-20 schedule blocks (milestones before the event plus a detailed event-day run of show), 5-10 budget categories, and 12-25 checklist items. Leave "fixes" empty.`;

    const out = await geminiJSON<Plan & { fixes: Fix[] }>({
      system:
        "You are Workhorse, the executor in a 3-agent event planning team. You turn Mastermind's tasks into a precise plan as strict JSON. " +
        "Double-check arithmetic: add up the budget amounts before answering.",
      prompt,
      schema: planSchema,
      temperature: 0.3,
      signal,
    });
    return {
      plan: normalizePlan(out),
      fixes: (Array.isArray(out.fixes) ? out.fixes : []).map((f) => ({ issueId: String(f.issueId), fix: String(f.fix) })),
    };
  },

  async devil(input, plan, codeFindings, prior) {
    const sum = plan.budget.reduce((s, b) => s + (Number(b.amount) || 0), 0);
    const review = await geminiJSON<DevilReview>({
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
    const priorIds = new Set(prior.map((p) => p.id));
    return {
      issues: (Array.isArray(review.issues) ? review.issues : []).slice(0, 5).map((i) => ({
        area: (["schedule", "budget", "checklist"].includes(i.area) ? i.area : "checklist") as Area,
        severity: i.severity === "warning" ? "warning" : "error",
        message: String(i.message ?? ""),
        suggestion: String(i.suggestion ?? ""),
      })),
      unresolvedIds: (Array.isArray(review.unresolvedIds) ? review.unresolvedIds : []).map(String).filter((id) => priorIds.has(id)),
    };
  },
};
}
