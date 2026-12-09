/**
 * Shared prompt context and Gemini structured-output schemas for the three agents:
 * Mastermind, Workhorse and Devil's Advocate.
 * Every agent call uses `responseMimeType: application/json` + `responseSchema`.
 */
import { daysUntil, GUEST_REQUIREMENTS } from "../checks";
import type { GSchema } from "../gemini";
import type { EventInput, Issue } from "../types";

// ---------- Shared prompt context ----------

const FOOD_LABEL = { veg: "pure vegetarian (no meat, fish or eggs)", "non-veg": "non-vegetarian menu allowed", mixed: "mixed veg and non-veg", jain: "Jain (vegetarian, no onion, garlic or root vegetables)" } as const;

/** Builds the event facts block shared by every agent prompt. */
export function context(input: EventInput) {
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

export const RULES = `HARD RULES (a code validator will reject the plan if any is broken):
- Budget: whole-rupee integers; the amounts MUST add up to EXACTLY the total budget. Include a catering/food line.
- Schedule: every block has date YYYY-MM-DD, start/end HH:MM (24h), end after start, no overlapping blocks on the same date.
  Dates must be between today and the event date inclusive, and the event date must contain the event-day run of show.
- Checklist: due dates YYYY-MM-DD between today and the event date inclusive. Cover every must-have item for the guest count.
- Be realistic about lead times: if there are few days left, compress tasks instead of using past dates.`;

/** Formats a list of issues for a prompt; empty string when there are none. */
export function list(title: string, items: Issue[]) {
  if (!items.length) return "";
  return `${title}\n${items.map((i) => `- [${i.id}] (${i.area}${i.source === "user" ? "" : `, ${i.severity}`}) ${i.message}${i.suggestion ? ` Suggestion: ${i.suggestion}` : ""}`).join("\n")}\n`;
}

// ---------- Schemas ----------

/** Shorthand for a Gemini STRING schema. */
const S = (description?: string): GSchema => ({ type: "STRING", ...(description ? { description } : {}) });

export const briefSchema: GSchema = {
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

export const planSchema: GSchema = {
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

export const reviewSchema: GSchema = {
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
