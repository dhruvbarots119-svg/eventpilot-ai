import { beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, serverToday } from "@/lib/dates";
import { demoAgents } from "@/lib/demo";
import { runCodeChecks } from "@/lib/checks";
import { runPipeline } from "@/lib/pipeline";
import { parseEventInput } from "@/lib/schema";
import type { EventInput, StreamEvent } from "@/lib/types";

const today = serverToday();
const base = { eventType: "Wedding", eventDate: addDays(today, 40), budget: 500000, guests: 150, today };

async function plan(over: Partial<EventInput>) {
  const parsed = parseEventInput({ ...base, ...over });
  if (!parsed.ok) throw new Error(parsed.error);
  const events: StreamEvent[] = [];
  await runPipeline(parsed.data, { agents: demoAgents(0), mode: "demo", emit: (e) => events.push(e) });
  const result = events.find((e) => e.type === "result");
  if (result?.type !== "result") throw new Error("no result");
  return { input: parsed.data, result };
}

describe("edge cases", () => {
  beforeEach(() => vi.useRealTimers());

  it("rejects a past event date", () => {
    const r = parseEventInput({ ...base, eventDate: addDays(today, -1) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/past/);
  });

  it("rejects a date more than 2 years out", () => {
    expect(parseEventInput({ ...base, eventDate: addDays(today, 800) }).ok).toBe(false);
  });

  it("rejects a budget of 0 and negative guests", () => {
    expect(parseEventInput({ ...base, budget: 0 }).ok).toBe(false);
    expect(parseEventInput({ ...base, guests: -5 }).ok).toBe(false);
    expect(parseEventInput({ ...base, guests: 0 }).ok).toBe(false);
  });

  it("rejects non-numeric and oversized fields", () => {
    expect(parseEventInput({ ...base, budget: "lots" }).ok).toBe(false);
    expect(parseEventInput({ ...base, notes: "x".repeat(501) }).ok).toBe(false);
    expect(parseEventInput({ ...base, startTime: "25:00" }).ok).toBe(false);
  });

  it("accepts an event today", () => {
    expect(parseEventInput({ ...base, eventDate: today }).ok).toBe(true);
  });

  it.each([1, 10000])("plans a valid event for %i guest(s)", async (guests) => {
    const { input, result } = await plan({ guests, budget: guests === 1 ? 5000 : 5_00_00_000 });
    expect(result.plan.budget.reduce((s, b) => s + b.amount, 0)).toBe(input.budget);
    expect(runCodeChecks(result.plan, input).filter((f) => f.severity === "error")).toEqual([]);
  });

  it("plans an event happening tomorrow (tight lead time)", async () => {
    const { input, result } = await plan({ eventDate: addDays(today, 1) });
    for (const c of result.plan.checklist) expect(c.due >= input.today && c.due <= input.eventDate).toBe(true);
  });

  it("plans the brief's demo: wedding, 150 guests, ₹5,00,000", async () => {
    const { result } = await plan({});
    expect(result.meta.revisionRounds).toBeLessThanOrEqual(2);
    expect(result.plan.budget.reduce((s, b) => s + b.amount, 0)).toBe(500000);
  });
});
