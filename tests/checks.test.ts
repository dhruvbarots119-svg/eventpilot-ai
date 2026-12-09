import { describe, expect, it } from "vitest";
import { repairPlan, runCodeChecks } from "@/lib/checks";
import { budgetTotal } from "@/lib/plan";
import { goodPlan, input } from "./fixtures";

const keys = (p = goodPlan(), i = input) => runCodeChecks(p, i).map((f) => f.key);

describe("runCodeChecks", () => {
  it("passes a valid plan", () => {
    expect(runCodeChecks(goodPlan(), input)).toEqual([]);
  });

  it("flags a budget that does not sum to the total", () => {
    const p = goodPlan();
    p.budget[0].amount += 1;
    expect(keys(p)).toContain("budget-sum");
  });

  it("flags dates in the past and after the event", () => {
    const p = goodPlan();
    p.checklist[0].due = "2026-12-01";
    p.schedule[0].date = "2027-02-01";
    expect(keys(p)).toEqual(expect.arrayContaining(["checklist-past", "schedule-after"]));
  });

  it("flags reversed and overlapping times", () => {
    const p = goodPlan();
    p.schedule[2].start = "16:00";
    expect(keys(p)).toContain("schedule-overlap");
    p.schedule[2] = { ...p.schedule[2], start: "22:00", end: "18:00" };
    expect(keys(p)).toContain("schedule-time-order");
  });

  it("requires a weather plan for outdoor events", () => {
    const p = goodPlan();
    p.checklist = p.checklist.filter((c) => c.id !== "c7");
    expect(keys(p)).toContain("checklist-weather");
    expect(keys(p, { ...input, venueSetting: "indoor" })).not.toContain("checklist-weather");
  });

  it("warns about non-veg items for a veg event, ignoring negations", () => {
    const p = goodPlan();
    p.budget[0].notes = "Chicken and mutton counters";
    expect(keys(p)).toContain("food-pref");
    for (const note of ["No chicken or mutton", "Without eggs, fish or meat", "Egg-free desserts"]) {
      p.budget[0].notes = note;
      expect(keys(p), note).not.toContain("food-pref");
    }
    p.budget[0].notes = "No onion; chicken tikka";
    expect(keys(p)).toContain("food-pref");
  });

  it("requires items that scale with the guest count", () => {
    const p = goodPlan();
    p.checklist = p.checklist.filter((c) => c.id !== "c5" && c.id !== "c6");
    expect(keys(p)).toContain("checklist-guest-items");
    expect(keys(p, { ...input, guests: 50 })).not.toContain("checklist-guest-items");
  });
});

describe("repairPlan", () => {
  it("fixes a broken plan so every error check passes and the budget is exact", () => {
    const p = goodPlan();
    p.budget = p.budget.map((b) => ({ ...b, amount: Math.round(b.amount * 1.137) + 3 }));
    p.checklist[0].due = "2025-01-01";
    p.schedule[2] = { ...p.schedule[2], start: "22:00", end: "18:00" };
    p.checklist = p.checklist.filter((c) => c.id !== "c7");
    const { plan, fixes } = repairPlan(p, input);
    expect(budgetTotal(plan)).toBe(input.budget);
    expect(plan.budget.every((b) => Number.isInteger(b.amount) && b.amount >= 0)).toBe(true);
    expect(runCodeChecks(plan, input).filter((f) => f.severity === "error")).toEqual([]);
    expect(Object.keys(fixes).length).toBeGreaterThan(0);
  });

  it("adds a catering line when it is missing", () => {
    const p = goodPlan();
    p.budget = p.budget.filter((b) => b.category !== "Catering");
    const { plan } = repairPlan(p, input);
    expect(plan.budget.some((b) => /cater/i.test(b.category))).toBe(true);
    expect(budgetTotal(plan)).toBe(input.budget);
  });
});
