import { describe, expect, it } from "vitest";
import { runCodeChecks } from "@/lib/checks";
import { demoAgents } from "@/lib/demo";
import { MAX_REVISIONS, runPipeline } from "@/lib/pipeline";
import { budgetTotal } from "@/lib/plan";
import type { RunResult, StreamEvent } from "@/lib/types";
import { input } from "./fixtures";

async function run(refine?: Parameters<typeof runPipeline>[2]) {
  const events: StreamEvent[] = [];
  await runPipeline(input, { agents: demoAgents(0), mode: "demo", emit: (e) => events.push(e) }, refine);
  const result = events.find((e) => e.type === "result") as ({ type: "result" } & RunResult) | undefined;
  return { events, result: result! };
}

describe("runPipeline (demo agents)", () => {
  it("catches issues, sends them back, and ends with a plan that passes every check", async () => {
    const { events, result } = await run();
    expect(events.some((e) => e.type === "error")).toBe(false);
    const agents = new Set(events.flatMap((e) => (e.type === "step" ? [e.step.agent] : [])));
    expect([...agents]).toEqual(expect.arrayContaining(["mastermind", "workhorse", "devil", "code"]));
    expect(result.meta.issuesCaught).toBeGreaterThan(0);
    expect(result.meta.revisionRounds).toBeLessThanOrEqual(MAX_REVISIONS);
    expect(budgetTotal(result.plan)).toBe(input.budget);
    expect(runCodeChecks(result.plan, input).filter((f) => f.severity === "error")).toEqual([]);
    expect(result.plan.checklist.every((c) => c.id)).toBe(true);
  });

  it("applies a free-text refinement and keeps the budget exact", async () => {
    const first = await run();
    const decorBefore = first.result.plan.budget.find((b) => /decor/i.test(b.category))!.amount;
    const { result } = await run({ brief: first.result.brief, plan: first.result.plan, instruction: "Give more budget to decor" });
    const req = result.issues.find((i) => i.source === "user")!;
    expect(req.status).toBe("fixed");
    expect(result.plan.budget.find((b) => /decor/i.test(b.category))!.amount).toBeGreaterThan(decorBefore);
    expect(budgetTotal(result.plan)).toBe(input.budget);
  });

  it("reports requests the demo cannot apply as unresolved", async () => {
    const first = await run();
    const { result } = await run({ brief: first.result.brief, plan: first.result.plan, instruction: "Translate everything into French" });
    expect(result.issues.find((i) => i.source === "user")!.status).toBe("unresolved");
  });

  it("stops when the request is aborted", async () => {
    const ctrl = new AbortController();
    ctrl.abort();
    await expect(runPipeline(input, { agents: demoAgents(0), mode: "demo", emit: () => {}, signal: ctrl.signal })).rejects.toThrow();
  });
});
