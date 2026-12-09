import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, serverToday } from "@/lib/dates";
import { logisticsEstimates, eventDayHours } from "@/lib/logistics";
import { parseSseFrame } from "@/lib/use-run";
import { goodPlan, input } from "./fixtures";

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("GEMINI_API_KEY", "");
  vi.stubEnv("DEMO_DELAY_MS", "0");
});
afterEach(() => vi.unstubAllEnvs());

const body = { eventType: "Birthday", eventDate: addDays(serverToday(), 20), budget: 60000, guests: 30 };
const req = (b: unknown, ip: string) => new Request("http://x/api/plan", { method: "POST", headers: { "x-forwarded-for": ip }, body: JSON.stringify(b) });

describe("SSE streaming + dedupe cache", () => {
  it("round-trips events through SSE frames", async () => {
    const { sseFrame } = await import("@/lib/server/run-stream");
    const ev = { type: "error" as const, message: "multi\nline" };
    expect(parseSseFrame(sseFrame(ev).trim())).toEqual(ev);
    expect(parseSseFrame(": keep-alive")).toBeNull();
  });

  it("replays an identical request from the cache", async () => {
    const { POST } = await import("@/app/api/plan/route");
    const a = await POST(req(body, "3.3.3.3"));
    expect(a.headers.get("x-cache")).toBe("MISS");
    const first = await a.text();
    const b = await POST(req(body, "3.3.3.3"));
    expect(b.headers.get("x-cache")).toBe("HIT");
    expect(await b.text()).toBe(first);
    const { clearRunCache } = await import("@/lib/server/run-stream");
    clearRunCache();
    expect((await POST(req(body, "3.3.3.3"))).headers.get("x-cache")).toBe("MISS");
  });

  it("maps internal errors to friendly messages", async () => {
    const { friendly } = await import("@/lib/server/run-stream");
    expect(friendly(new Error("Gemini 403: denied"))).toMatch(/key was rejected/);
    expect(friendly(new Error("Gemini 429: slow down"))).toMatch(/rate limit/);
    expect(friendly(new Error("Gemini 503: busy"))).toMatch(/overloaded/);
    expect(friendly(new Error("The operation timed out"))).toMatch(/too long/);
    expect(friendly("")).toBe("Something went wrong.");
  });
});

describe("POST /api/refine", () => {
  it("applies a change request and keeps the budget exact", async () => {
    const { POST } = await import("@/app/api/refine/route");
    const res = await POST(
      new Request("http://x/api/refine", {
        method: "POST",
        headers: { "x-forwarded-for": "4.4.4.4" },
        body: JSON.stringify({ input: { ...input, today: serverToday(), eventDate: addDays(serverToday(), 45) }, brief: { summary: "", assumptions: [], tasks: [] }, plan: goodPlan(), instruction: "Spend more on decor" }),
      }),
    );
    expect(res.status).toBe(200);
    const result = (await res.text()).split("\n\n").map((f) => parseSseFrame(f)).find((e) => e?.type === "result");
    expect(result?.type === "result" && result.plan.budget.reduce((s, b) => s + b.amount, 0)).toBe(900000);
  });

  it("rejects an empty instruction", async () => {
    const { POST } = await import("@/app/api/refine/route");
    const res = await POST(new Request("http://x/api/refine", { method: "POST", body: JSON.stringify({ input, brief: {}, plan: goodPlan(), instruction: "" }) }));
    expect(res.status).toBe(400);
  });
});

describe("logistics estimates", () => {
  it("scales with guests and adds outdoor/security items", () => {
    const est = logisticsEstimates({ ...input, guests: 240 }, goodPlan());
    expect(est.find((e) => e.key === "tables")?.value).toBe("30");
    expect(est.map((e) => e.key)).toEqual(expect.arrayContaining(["parking", "security", "tent"]));
    expect(eventDayHours(goodPlan(), input)).toBe(8);
    expect(eventDayHours({ ...goodPlan(), schedule: [] }, input)).toBe(0);
  });
});
