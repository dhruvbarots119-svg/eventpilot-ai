// Rule-of-thumb quantity estimates from the guest count. Deterministic, shown as estimates in the UI.

import { toMinutes } from "./dates";
import type { EventInput, Plan } from "./types";

export type Estimate = { key: string; label: string; value: string; basis: string };

/** Length in hours of the event-day run of show (0 if the event day has no blocks). */
export function eventDayHours(plan: Plan, input: EventInput) {
  const day = plan.schedule.filter((s) => s.date === input.eventDate);
  if (!day.length) return 0;
  const start = Math.min(...day.map((s) => toMinutes(s.start)));
  const end = Math.max(...day.map((s) => toMinutes(s.end)));
  return Math.max(0, (end - start) / 60);
}

/** Rule-of-thumb quantities (tables, chairs, water, staff…) scaled to the guest count. */
export function logisticsEstimates(input: EventInput, plan: Plan): Estimate[] {
  const g = input.guests;
  const hours = Math.max(3, eventDayHours(plan, input) || 5);
  const out: Estimate[] = [
    { key: "tables", label: "Round tables", value: `${Math.ceil(g / 8)}`, basis: "8 guests per 5-ft round table" },
    { key: "chairs", label: "Chairs", value: `${Math.ceil(g * 1.05)}`, basis: "Guest count + 5% spare" },
    { key: "servings", label: "Meal servings", value: `${Math.ceil(g * 1.1)}`, basis: "Guest count + 10% buffer" },
    { key: "water", label: "Drinking water", value: `${Math.ceil(g * Math.min(2, 0.25 * hours))} L`, basis: `~250 ml per guest per hour over ${Math.round(hours)} h (max 2 L)` },
    { key: "staff", label: "Service staff", value: `${Math.ceil(g / 20)}`, basis: "1 server per 20 guests (buffet)" },
    { key: "restrooms", label: "Restrooms needed", value: `${Math.max(1, Math.ceil(g / 75))}`, basis: "1 per 75 guests" },
  ];
  if (g >= 30) out.push({ key: "parking", label: "Parking spaces", value: `${Math.ceil(g / 3)}`, basis: "~3 guests per car" });
  if (g >= 100) out.push({ key: "security", label: "Security staff", value: `${Math.ceil(g / 100)}`, basis: "1 guard per 100 guests" });
  if (input.venueSetting === "outdoor") out.push({ key: "tent", label: "Tent / canopy area", value: `${Math.ceil(g * 1.2)} m²`, basis: "~1.2 m² per seated guest" });
  return out;
}
