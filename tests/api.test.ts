import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, serverToday } from "@/lib/dates";

const valid = () => ({ eventType: "Birthday", eventDate: addDays(serverToday(), 30), budget: 50000, guests: 40 });
const post = (body: unknown, ip = "1.1.1.1") =>
  new Request("http://localhost/api/plan", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": ip }, body: typeof body === "string" ? body : JSON.stringify(body) });

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("GEMINI_API_KEY", "");
  vi.stubEnv("DEMO_DELAY_MS", "0");
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/plan", () => {
  it("rejects malformed JSON and invalid input with 400", async () => {
    const { POST } = await import("@/app/api/plan/route");
    expect((await POST(post("{not json"))).status).toBe(400);
    expect((await POST(post({ ...valid(), notes: "x".repeat(70_000) }))).status).toBe(400);
    const bad = await POST(post({ ...valid(), budget: 10 }));
    expect(bad.status).toBe(400);
    expect((await bad.json()).error).toMatch(/budget/i);
    expect((await POST(post({ ...valid(), eventDate: addDays(serverToday(), -3) }))).status).toBe(400);
  });

  it("streams a plan for valid input", async () => {
    const { POST } = await import("@/app/api/plan/route");
    const res = await POST(post(valid(), "2.2.2.2"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/text\/event-stream/);
    const lines = (await res.text()).trim().split("\n\n").map((f) => JSON.parse(f.split("\n").find((l) => l.startsWith("data:"))!.slice(5)));
    const result = lines.find((l) => l.type === "result");
    expect(result.plan.budget.reduce((s: number, b: { amount: number }) => s + b.amount, 0)).toBe(50000);
  });

  it("rate-limits repeated requests from one IP", async () => {
    vi.stubEnv("RATE_LIMIT_PER_10_MIN", "2");
    const { rateLimit } = await import("@/lib/server/run-stream");
    const req = () => post(valid(), "9.9.9.9");
    expect(rateLimit(req()).ok).toBe(true);
    expect(rateLimit(req()).ok).toBe(true);
    const third = rateLimit(req());
    expect(third.ok).toBe(false);
    expect(rateLimit(post(valid(), "8.8.8.8")).ok).toBe(true);
  });

  it("never exposes the API key from the mode probe", async () => {
    vi.stubEnv("GEMINI_API_KEY", "secret-key-123");
    const { GET } = await import("@/app/api/plan/route");
    const text = await (await GET()).text();
    expect(text).not.toContain("secret-key-123");
    expect(JSON.parse(text).mode).toBe("gemini");
  });
});
