import { beforeEach, describe, expect, it, vi } from "vitest";
import { goodPlan, input } from "./fixtures";

const geminiJSON = vi.fn();
vi.mock("@/lib/gemini", () => ({ geminiJSON: (...a: unknown[]) => geminiJSON(...a) }));

const { geminiAgents } = await import("@/lib/agents");
const { normalizeBrief } = await import("@/lib/agents/mastermind");
const { normalizeReview } = await import("@/lib/agents/devilsAdvocate");
const { partSchema } = await import("@/lib/agents/workhorse");
const { context } = await import("@/lib/agents/prompts");

const brief = { summary: "s", assumptions: [], tasks: [{ id: "T1", part: "budget" as const, title: "Split", instructions: "35% food" }] };

beforeEach(() => geminiJSON.mockReset());

describe("Mastermind", () => {
  it("returns a normalised brief from Gemini structured output", async () => {
    geminiJSON.mockResolvedValueOnce({ summary: "Plan", assumptions: ["a"], tasks: [{ part: "nope", title: "x" }] });
    const b = await geminiAgents().mastermind(input);
    expect(b.tasks[0]).toEqual({ id: "T1", part: "checklist", title: "x", instructions: "" });
    expect(geminiJSON.mock.calls[0][0].system).toMatch(/You are Mastermind/);
  });

  it("survives a null response", () => {
    expect(normalizeBrief(null)).toEqual({ summary: "", assumptions: [], tasks: [] });
  });
});

describe("Workhorse", () => {
  it("drafts schedule, budget and checklist in three parallel calls", async () => {
    const p = goodPlan();
    geminiJSON.mockImplementation(async (opts?: { schema: { required: string[] } }) => {
      if (!opts) return {};
      const { schema } = opts;
      const part = schema.required[0] as "schedule" | "budget" | "checklist";
      return { [part]: p[part] };
    });
    const out = await geminiAgents().workhorse(input, brief);
    expect(geminiJSON).toHaveBeenCalledTimes(3);
    expect(out.plan.budget.reduce((s, b) => s + b.amount, 0)).toBe(900000);
    expect(out.fixes).toEqual([]);
  });

  it("revises in one call and reports fixes", async () => {
    geminiJSON.mockResolvedValueOnce({ ...goodPlan(), fixes: [{ issueId: "DA-1", fix: "Moved it" }] });
    const issue = { id: "DA-1", round: 1, source: "devil" as const, area: "schedule" as const, severity: "error" as const, message: "Overlap", status: "open" as const };
    const out = await geminiAgents().workhorse(input, brief, goodPlan(), [issue]);
    expect(geminiJSON).toHaveBeenCalledTimes(1);
    expect(out.fixes).toEqual([{ issueId: "DA-1", fix: "Moved it" }]);
  });

  it("builds a single-part schema", () => {
    expect(partSchema("budget")).toMatchObject({ required: ["budget"] });
  });
});

describe("Devil's Advocate", () => {
  it("caps issues at 5 and drops unknown ids", async () => {
    geminiJSON.mockResolvedValueOnce({
      issues: Array.from({ length: 8 }, () => ({ area: "x", severity: "bad", message: "m", suggestion: "s" })),
      unresolvedIds: ["P1", "ghost"],
    });
    const prior = [{ id: "P1", round: 1, source: "devil" as const, area: "budget" as const, severity: "error" as const, message: "m", status: "open" as const }];
    const r = await geminiAgents().devilsAdvocate(input, goodPlan(), [], prior);
    expect(r.issues).toHaveLength(5);
    expect(r.issues[0]).toMatchObject({ area: "checklist", severity: "error" });
    expect(r.unresolvedIds).toEqual(["P1"]);
  });

  it("handles malformed review JSON", () => {
    expect(normalizeReview({ issues: "nope" } as never, [])).toEqual({ issues: [], unresolvedIds: [] });
  });
});

describe("prompt context", () => {
  it("includes the hard facts and escapes triple quotes in notes", () => {
    const c = context({ ...input, notes: 'say """hi"""' });
    expect(c).toContain("₹9,00,000");
    expect(c).toContain("220");
    expect(c).not.toContain('"""hi"""');
  });
});
