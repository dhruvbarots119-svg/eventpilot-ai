import { toMinutes } from "./dates";
import type { Plan } from "./types";

/** Short random id for plan rows. */
export const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID().slice(0, 8)
    : Math.random().toString(36).slice(2, 10);

/** Give every row a stable id (kept if it already has one). */
export function assignIds(p: Plan): Plan {
  return {
    schedule: p.schedule.map((s) => ({ ...s, id: s.id || uid() })),
    budget: p.budget.map((b) => ({ ...b, id: b.id || uid() })),
    checklist: p.checklist.map((c) => ({ ...c, id: c.id || uid() })),
  };
}

/** Sorts schedule by date/time, budget by amount, checklist by due date. */
export function sortPlan(p: Plan): Plan {
  return {
    schedule: [...p.schedule].sort((a, b) => (a.date === b.date ? toMinutes(a.start) - toMinutes(b.start) : a.date < b.date ? -1 : 1)),
    budget: [...p.budget].sort((a, b) => b.amount - a.amount),
    checklist: [...p.checklist].sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0)),
  };
}

/** Sum of all budget lines. */
export const budgetTotal = (p: Plan) => p.budget.reduce((s, b) => s + (Number.isFinite(b.amount) ? b.amount : 0), 0);
