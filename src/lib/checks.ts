// Deterministic code checks. These run on every Workhorse draft so mistakes are caught
// even if the Devil's Advocate model misses them, and `repairPlan` is the last-resort
// fixer if errors survive both revision rounds.

import { addDays, clampDate, diffDays, fromMinutes, isDate, isTime, toMinutes } from "./dates";
import type { Area, ChecklistItem, EventInput, Plan } from "./types";

export type Finding = {
  key: string; // stable across rounds, so we can tell if a problem was fixed
  area: Area;
  severity: "error" | "warning";
  message: string;
  suggestion: string;
};

/** Formats rupees with Indian digit grouping, e.g. ₹5,00,000. */
export const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");

/** Items every event of a given size must have on its checklist. */
export const GUEST_REQUIREMENTS: {
  key: string;
  label: string;
  minGuests: number;
  pattern: RegExp;
  task: string;
  category: string;
  leadDays: number; // ideal days before the event
}[] = [
  { key: "venue", label: "venue booking", minGuests: 1, pattern: /venue|hall|banquet|location|lawn|space/i, task: "Book and confirm the venue", category: "Venue", leadDays: 30 },
  { key: "food", label: "catering / food", minGuests: 1, pattern: /cater|food|menu|meal|buffet|dinner|lunch|snack|tasting/i, task: "Finalise caterer and menu", category: "Catering", leadDays: 21 },
  { key: "invites", label: "invitations / RSVPs", minGuests: 10, pattern: /invit|rsvp|guest list/i, task: "Send invitations and track RSVPs", category: "Guests", leadDays: 21 },
  { key: "seating", label: "seating plan / chairs & tables", minGuests: 30, pattern: /seat|chair|table/i, task: "Arrange seating, chairs and tables for all guests", category: "Logistics", leadDays: 7 },
  { key: "parking", label: "parking / guest transport", minGuests: 100, pattern: /parking|transport|valet|shuttle/i, task: "Arrange parking and valet / guest transport", category: "Logistics", leadDays: 7 },
  { key: "safety", label: "security & first aid", minGuests: 150, pattern: /security|first[ -]?aid|medical|safety|crowd/i, task: "Book security staff and a first-aid kit / medic", category: "Safety", leadDays: 7 },
];

const WEATHER_RE = /weather|rain|tent|canopy|shamiana|backup|umbrella/i;
const NONVEG_RE = /\b(chicken|mutton|fish|prawns?|eggs?|meat|non[- ]?veg|seafood)\b/i;
const NV = "(?:chicken|mutton|fish|prawns?|eggs?|meat|non[- ]?veg|seafood)";
// "no chicken or mutton", "without eggs, fish", "egg-free": negated mentions don't count.
const NEGATED_RE = new RegExp(`\\b(?:no|without|zero|avoid|excluding|exclude)\\s+${NV}(?:\\s*(?:,|/|or|and|nor)\\s*${NV})*\\b|\\b${NV}[- ]?free\\b`, "gi");

function listDates(items: string[], max = 4) {
  const shown = items.slice(0, max).join(", ");
  return items.length > max ? `${shown} +${items.length - max} more` : shown;
}

/** Deterministic checks: budget sum, dates, timings, guest-count items, weather backup, food preference. */
export function runCodeChecks(plan: Plan, input: EventInput): Finding[] {
  const out: Finding[] = [];
  const { today, eventDate, budget, guests } = input;

  // ---------- Budget ----------
  if (plan.budget.length === 0) {
    out.push({ key: "budget-empty", area: "budget", severity: "error", message: "The budget split is empty.", suggestion: "Split the full budget across categories." });
  } else {
    const bad = plan.budget.filter((b) => !Number.isInteger(b.amount) || b.amount < 0);
    if (bad.length)
      out.push({ key: "budget-invalid", area: "budget", severity: "error", message: `${bad.length} budget line(s) are not whole, non-negative rupee amounts (${bad.map((b) => b.category).join(", ")}).`, suggestion: "Use whole rupee integers ≥ 0." });

    const sum = plan.budget.reduce((s, b) => s + (Number.isFinite(b.amount) ? b.amount : 0), 0);
    if (sum !== budget) {
      const diff = sum - budget;
      out.push({
        key: "budget-sum",
        area: "budget",
        severity: "error",
        message: `Budget lines add up to ${inr(sum)}, but the budget is ${inr(budget)} (${diff > 0 ? "over" : "under"} by ${inr(Math.abs(diff))}).`,
        suggestion: `Adjust amounts so they total exactly ${inr(budget)}.`,
      });
    }

    const seen = new Map<string, number>();
    for (const b of plan.budget) {
      const k = b.category.trim().toLowerCase();
      seen.set(k, (seen.get(k) ?? 0) + 1);
    }
    const dups = [...seen].filter(([, n]) => n > 1).map(([k]) => k);
    if (dups.length)
      out.push({ key: "budget-dup", area: "budget", severity: "warning", message: `Duplicate budget categories: ${dups.join(", ")}.`, suggestion: "Merge duplicate categories into one line." });

    if (!plan.budget.some((b) => /cater|food|meal|f&b|menu/i.test(b.category)))
      out.push({ key: "budget-food", area: "budget", severity: "error", message: `No food / catering line in the budget for ${guests} guests.`, suggestion: "Add a Catering line sized to the guest count." });
  }

  // ---------- Schedule ----------
  if (plan.schedule.length === 0) {
    out.push({ key: "schedule-empty", area: "schedule", severity: "error", message: "The schedule is empty.", suggestion: "Add time blocks from today up to the event." });
  } else {
    const badFmt = plan.schedule.filter((s) => !isDate(s.date) || !isTime(s.start) || !isTime(s.end));
    if (badFmt.length)
      out.push({ key: "schedule-format", area: "schedule", severity: "error", message: `${badFmt.length} schedule block(s) have an invalid date or time (${badFmt.map((s) => s.title).join(", ")}).`, suggestion: "Use YYYY-MM-DD dates and HH:MM 24-hour times." });

    const valid = plan.schedule.filter((s) => isDate(s.date) && isTime(s.start) && isTime(s.end));
    const past = valid.filter((s) => s.date < today);
    if (past.length)
      out.push({ key: "schedule-past", area: "schedule", severity: "error", message: `${past.length} schedule block(s) are dated in the past (before ${today}): ${listDates(past.map((s) => `${s.title} on ${s.date}`))}.`, suggestion: `Move them to ${today} or later.` });

    const after = valid.filter((s) => s.date > eventDate);
    if (after.length)
      out.push({ key: "schedule-after", area: "schedule", severity: "error", message: `${after.length} schedule block(s) fall after the event date (${eventDate}): ${listDates(after.map((s) => `${s.title} on ${s.date}`))}.`, suggestion: "The schedule must end on the event date." });

    const backwards = valid.filter((s) => toMinutes(s.end) <= toMinutes(s.start));
    if (backwards.length)
      out.push({ key: "schedule-time-order", area: "schedule", severity: "error", message: `${backwards.length} block(s) end before they start: ${listDates(backwards.map((s) => `${s.title} (${s.start}–${s.end})`))}.`, suggestion: "Each block's end time must be after its start time." });

    const overlaps: string[] = [];
    const byDate = new Map<string, typeof valid>();
    for (const s of valid) byDate.set(s.date, [...(byDate.get(s.date) ?? []), s]);
    for (const [date, blocks] of byDate) {
      const sorted = [...blocks].sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
      for (let i = 1; i < sorted.length; i++) {
        if (toMinutes(sorted[i].start) < toMinutes(sorted[i - 1].end))
          overlaps.push(`"${sorted[i - 1].title}" and "${sorted[i].title}" on ${date}`);
      }
    }
    if (overlaps.length)
      out.push({ key: "schedule-overlap", area: "schedule", severity: "error", message: `Overlapping time blocks: ${listDates(overlaps, 3)}.`, suggestion: "Make blocks on the same day back-to-back, not overlapping." });

    if (!valid.some((s) => s.date === eventDate))
      out.push({ key: "schedule-eventday", area: "schedule", severity: "error", message: `No time blocks are scheduled on the event day (${eventDate}).`, suggestion: "Add the event-day run of show." });
  }

  // ---------- Checklist ----------
  if (plan.checklist.length === 0) {
    out.push({ key: "checklist-empty", area: "checklist", severity: "error", message: "The checklist is empty.", suggestion: "Add tasks with due dates." });
  } else {
    const badFmt = plan.checklist.filter((c) => !isDate(c.due));
    if (badFmt.length)
      out.push({ key: "checklist-format", area: "checklist", severity: "error", message: `${badFmt.length} checklist item(s) have an invalid due date.`, suggestion: "Use YYYY-MM-DD." });

    const past = plan.checklist.filter((c) => isDate(c.due) && c.due < today);
    if (past.length)
      out.push({ key: "checklist-past", area: "checklist", severity: "error", message: `${past.length} checklist item(s) are due in the past: ${listDates(past.map((c) => `${c.task} (${c.due})`))}.`, suggestion: `Set due dates on or after ${today}.` });

    const after = plan.checklist.filter((c) => isDate(c.due) && c.due > eventDate);
    if (after.length)
      out.push({ key: "checklist-after", area: "checklist", severity: "error", message: `${after.length} checklist item(s) are due after the event: ${listDates(after.map((c) => `${c.task} (${c.due})`))}.`, suggestion: "Every task must be due on or before the event date." });
  }

  if (input.venueSetting === "outdoor" && !WEATHER_RE.test(plan.checklist.map((c) => c.task).join(" | ")))
    out.push({ key: "checklist-weather", area: "checklist", severity: "error", message: "Outdoor venue but no weather backup (tent / canopy / rain plan) on the checklist.", suggestion: "Add a task to book a tent or canopy and agree a rain plan with the venue." });

  if (input.foodPref === "veg" || input.foodPref === "jain") {
    const all = [...plan.checklist.map((c) => c.task), ...plan.budget.map((b) => `${b.category} ${b.notes}`), ...plan.schedule.map((s) => `${s.title} ${s.notes}`)];
    const hits = all.filter((t) => NONVEG_RE.test(t.replace(NEGATED_RE, "")));
    if (hits.length)
      out.push({ key: "food-pref", area: "budget", severity: "warning", message: `The event is ${input.foodPref === "jain" ? "Jain" : "vegetarian"} but the plan mentions non-veg items: ${listDates(hits, 2)}.`, suggestion: "Replace them with vegetarian options." });
  }

  const text = plan.checklist.map((c) => `${c.task} ${c.category}`).join(" | ");
  const missing = GUEST_REQUIREMENTS.filter((r) => guests >= r.minGuests && !r.pattern.test(text));
  if (missing.length)
    out.push({ key: "checklist-guest-items", area: "checklist", severity: "error", message: `Checklist is missing items needed for ${guests} guests: ${missing.map((m) => m.label).join(", ")}.`, suggestion: "Add a task for each missing item with a realistic due date." });

  return out;
}

/** Deterministic last-resort repair. Returns the repaired plan and a description per finding key. */
export function repairPlan(plan: Plan, input: EventInput): { plan: Plan; fixes: Record<string, string> } {
  const { today, eventDate, budget, guests } = input;
  const fixes: Record<string, string> = {};
  const p: Plan = structuredClone(plan);

  // Budget: whole non-negative numbers, then largest-remainder scaling so the total is exact.
  p.budget = p.budget.map((b) => ({ ...b, amount: Math.max(0, Math.round(Number(b.amount) || 0)) }));
  if (!p.budget.some((b) => /cater|food|meal|f&b|menu/i.test(b.category))) {
    p.budget.push({ category: "Catering", amount: Math.round(budget * 0.35), notes: `Food & beverages for ${guests} guests` });
    fixes["budget-food"] = "Added a Catering line (35% of budget) before rebalancing.";
  }
  const sum = p.budget.reduce((s, b) => s + b.amount, 0);
  if (sum !== budget) {
    if (sum === 0) {
      const each = Math.floor(budget / p.budget.length);
      p.budget.forEach((b, i) => (b.amount = each + (i < budget - each * p.budget.length ? 1 : 0)));
    } else {
      const raw = p.budget.map((b) => (b.amount * budget) / sum);
      const floors = raw.map(Math.floor);
      let rest = budget - floors.reduce((s, n) => s + n, 0);
      const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0]);
      for (const [, i] of order) {
        if (rest <= 0) break;
        floors[i]++;
        rest--;
      }
      p.budget.forEach((b, i) => (b.amount = floors[i]));
    }
    fixes["budget-sum"] = `Rescaled every line proportionally (largest-remainder rounding) so the total is exactly ${inr(budget)}.`;
  }
  fixes["budget-invalid"] = "Rounded all amounts to whole, non-negative rupees.";

  // Schedule: clamp dates, repair reversed times, then remove overlaps per day.
  p.schedule = p.schedule
    .filter((s) => isDate(s.date) && isTime(s.start) && isTime(s.end))
    .map((s) => {
      const date = clampDate(s.date, today, eventDate);
      let end = s.end;
      if (toMinutes(end) <= toMinutes(s.start)) end = fromMinutes(Math.min(toMinutes(s.start) + 60, 23 * 60 + 59));
      return { ...s, date, end };
    })
    .sort((a, b) => (a.date === b.date ? toMinutes(a.start) - toMinutes(b.start) : a.date < b.date ? -1 : 1));
  for (let i = 1; i < p.schedule.length; i++) {
    const prev = p.schedule[i - 1];
    const cur = p.schedule[i];
    if (cur.date === prev.date && toMinutes(cur.start) < toMinutes(prev.end)) {
      const dur = Math.max(15, toMinutes(cur.end) - toMinutes(cur.start));
      cur.start = prev.end;
      cur.end = fromMinutes(Math.min(toMinutes(prev.end) + dur, 23 * 60 + 59));
      if (toMinutes(cur.end) <= toMinutes(cur.start)) {
        // no room left in the day: drop the block
        p.schedule.splice(i, 1);
        i--;
      }
    }
  }
  if (!p.schedule.some((s) => s.date === eventDate)) {
    p.schedule.push({ date: eventDate, start: "10:00", end: "18:00", title: `${input.eventType} — event day`, owner: "Event lead", notes: "Run of show" });
    fixes["schedule-eventday"] = "Added an event-day block.";
  }
  fixes["schedule-past"] = `Moved past-dated blocks to ${today}.`;
  fixes["schedule-after"] = `Moved blocks dated after the event to ${eventDate}.`;
  fixes["schedule-time-order"] = "Set reversed blocks to run for 1 hour from their start time.";
  fixes["schedule-overlap"] = "Shifted overlapping blocks to start when the previous block ends.";

  // Checklist: clamp dates and add missing guest-scaled items.
  p.checklist = p.checklist.map((c) => ({ ...c, due: isDate(c.due) ? clampDate(c.due, today, eventDate) : eventDate }));
  fixes["checklist-past"] = `Moved past due dates to ${today}.`;
  fixes["checklist-after"] = `Moved late due dates to ${eventDate}.`;
  fixes["checklist-format"] = `Set invalid due dates to ${eventDate}.`;
  const text = () => p.checklist.map((c) => `${c.task} ${c.category}`).join(" | ");
  const added: string[] = [];
  for (const r of GUEST_REQUIREMENTS) {
    if (guests >= r.minGuests && !r.pattern.test(text())) {
      const item: ChecklistItem = { task: r.task, category: r.category, priority: "high", due: clampDate(addDays(eventDate, -r.leadDays), today, eventDate) };
      p.checklist.push(item);
      added.push(r.task);
    }
  }
  if (input.venueSetting === "outdoor" && !WEATHER_RE.test(p.checklist.map((c) => c.task).join(" | "))) {
    p.checklist.push({ task: "Book a tent / canopy and agree a rain backup plan with the venue", category: "Venue", priority: "high", due: clampDate(addDays(eventDate, -10), today, eventDate) });
    fixes["checklist-weather"] = "Added a tent / canopy rain-backup task.";
  }
  if (added.length) fixes["checklist-guest-items"] = `Added: ${added.join("; ")}.`;
  p.checklist.sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));

  return { plan: p, fixes };
}

/** Coerce whatever the model returned into the Plan shape. */
export function normalizePlan(raw: unknown): Plan {
  const r = (raw ?? {}) as Record<string, unknown>;
  const arr = (v: unknown) => (Array.isArray(v) ? v : []);
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : v == null ? "" : String(v));
  const pad = (t: string) => (/^\d:\d\d$/.test(t) ? "0" + t : t);
  return {
    schedule: arr(r.schedule).map((s: Record<string, unknown>) => ({
      date: str(s.date),
      start: pad(str(s.start)),
      end: pad(str(s.end)),
      title: str(s.title) || "Untitled",
      owner: str(s.owner),
      notes: str(s.notes),
    })),
    budget: arr(r.budget).map((b: Record<string, unknown>) => ({
      category: str(b.category) || "Other",
      amount: typeof b.amount === "number" ? b.amount : Number(String(b.amount).replace(/[^\d.-]/g, "")),
      notes: str(b.notes),
    })),
    checklist: arr(r.checklist).map((c: Record<string, unknown>) => {
      const pr = str(c.priority).toLowerCase();
      return {
        task: str(c.task) || "Untitled task",
        due: str(c.due),
        category: str(c.category),
        priority: (pr === "high" || pr === "low" ? pr : "medium") as ChecklistItem["priority"],
      };
    }),
  };
}

/** Days from today to the event date. */
export function daysUntil(input: EventInput) {
  return diffDays(input.today, input.eventDate);
}
