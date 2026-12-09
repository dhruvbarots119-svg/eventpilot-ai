import { z } from "zod";
import { addDays, diffDays, isDate, serverToday } from "./dates";
import { FOOD_PREFS, PRIORITIES, VENUE_SETTINGS, type EventInput } from "./types";

const text = (max: number) => z.string().trim().max(max);
const date = z.string().refine(isDate, "Use a valid date (YYYY-MM-DD).");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM (24-hour).");

const eventInputSchema = z.object({
  eventType: text(60).min(1, "Event type is required."),
  eventDate: date,
  budget: z.coerce.number().finite().transform(Math.round).pipe(z.number().min(1000, "Budget must be at least ₹1,000.").max(1_000_000_000, "Budget must be at most ₹100 crore.")),
  guests: z.coerce.number().finite().transform(Math.round).pipe(z.number().min(1, "Add at least 1 guest.").max(100_000, "Guests must be at most 1,00,000.")),
  today: z.string().optional(),
  city: text(60).optional(),
  startTime: z.union([time, z.literal("")]).optional(),
  venueSetting: z.enum(VENUE_SETTINGS).optional(),
  foodPref: z.enum(FOOD_PREFS).optional(),
  priorities: z.array(z.enum(PRIORITIES)).max(PRIORITIES.length).optional(),
  notes: text(500).optional(),
});

const planSchema = z.object({
  schedule: z.array(z.object({ id: z.string().max(40).optional(), date: text(10), start: text(5), end: text(5), title: text(200), owner: text(100), notes: text(300) })).max(80),
  budget: z.array(z.object({ id: z.string().max(40).optional(), category: text(80), amount: z.number().finite(), notes: text(300) })).max(40),
  checklist: z.array(z.object({ id: z.string().max(40).optional(), task: text(300), due: text(10), category: text(80), priority: z.enum(["high", "medium", "low"]) })).max(120),
});

const briefSchema = z.object({
  summary: text(2000),
  assumptions: z.array(text(400)).max(20),
  tasks: z.array(z.object({ id: text(20), part: z.enum(["schedule", "budget", "checklist"]), title: text(200), instructions: text(1000) })).max(20),
});

const refineSchema = z.object({
  input: eventInputSchema,
  brief: briefSchema,
  plan: planSchema,
  instruction: text(400).min(3, "Describe the change you want."),
});

export type ParseResult<T> = { ok: true; data: T } | { ok: false; error: string };

function firstError(e: z.ZodError) {
  const i = e.issues[0];
  return i ? `${i.path.length ? i.path.join(".") + ": " : ""}${i.message}` : "Invalid request.";
}

/** Validate + normalise an event input. Trusts the browser's local date only within a day of the server's. */
export function parseEventInput(raw: unknown, opts: { allowPast?: boolean } = {}): ParseResult<EventInput> {
  const r = eventInputSchema.safeParse(raw);
  if (!r.success) return { ok: false, error: firstError(r.error) };
  const d = r.data;
  const server = serverToday();
  const today = d.today && isDate(d.today) && Math.abs(diffDays(server, d.today)) <= 1 ? d.today : server;
  if (!opts.allowPast && d.eventDate < today) return { ok: false, error: `Event date ${d.eventDate} is in the past.` };
  if (d.eventDate > addDays(today, 730)) return { ok: false, error: "Event date must be within the next 2 years." };
  return {
    ok: true,
    data: {
      eventType: d.eventType,
      eventDate: d.eventDate,
      budget: d.budget,
      guests: d.guests,
      today,
      city: d.city || undefined,
      startTime: d.startTime || undefined,
      venueSetting: d.venueSetting,
      foodPref: d.foodPref,
      priorities: d.priorities?.length ? [...new Set(d.priorities)] : undefined,
      notes: d.notes || undefined,
    },
  };
}

/** Validates a "Refine with AI" request body with Zod. */
export function parseRefine(raw: unknown) {
  const r = refineSchema.safeParse(raw);
  if (!r.success) return { ok: false as const, error: firstError(r.error) };
  const input = parseEventInput(r.data.input);
  if (!input.ok) return input;
  return { ok: true as const, data: { ...r.data, input: input.data } };
}
