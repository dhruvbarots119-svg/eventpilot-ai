import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ok = (payload: unknown) =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: typeof payload === "string" ? payload : JSON.stringify(payload) }] } }] }), { status: 200 });
const schema = { type: "OBJECT", properties: { a: { type: "STRING" } } } as const;

let fetchMock: ReturnType<typeof vi.fn<(url: string, init?: RequestInit) => Promise<Response>>>;

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.stubEnv("GEMINI_RETRY_MS", "0");
  vi.stubEnv("GEMINI_MODEL", "");
  fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const call = async () => {
  const { geminiJSON } = await import("@/lib/gemini");
  return geminiJSON<{ a: string }>({ system: "s", prompt: "p", schema });
};

describe("geminiJSON", () => {
  it("sends structured-output config and the key in a header, not the URL", async () => {
    fetchMock.mockResolvedValueOnce(ok({ a: "x" }));
    expect(await call()).toEqual({ a: "x" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).not.toContain("test-key");
    expect((init!.headers as Record<string, string>)["x-goog-api-key"]).toBe("test-key");
    const body = JSON.parse(String(init!.body));
    expect(body.generationConfig.responseMimeType).toBe("application/json");
    expect(body.generationConfig.responseSchema).toEqual(schema);
  });

  it("strips markdown fences", async () => {
    fetchMock.mockResolvedValueOnce(ok('```json\n{"a":"y"}\n```'));
    expect(await call()).toEqual({ a: "y" });
  });

  it("retries malformed AI JSON on the next model", async () => {
    fetchMock.mockResolvedValueOnce(ok("{not json")).mockResolvedValueOnce(ok({ a: "z" }));
    expect(await call()).toEqual({ a: "z" });
    expect(fetchMock.mock.calls[0][0]).not.toBe(fetchMock.mock.calls[1][0]);
  });

  it("rotates models on 503 overload", async () => {
    fetchMock.mockResolvedValueOnce(new Response("busy", { status: 503 })).mockResolvedValueOnce(ok({ a: "ok" }));
    expect(await call()).toEqual({ a: "ok" });
  });

  it("skips a 404 model permanently", async () => {
    fetchMock.mockResolvedValueOnce(new Response("gone", { status: 404 })).mockImplementation(async () => ok({ a: "ok" }));
    const { geminiJSON, geminiModel } = await import("@/lib/gemini");
    const first = geminiModel();
    await geminiJSON({ system: "s", prompt: "p", schema });
    expect(geminiModel()).not.toBe(first);
  });

  it("fails fast with a typed error on a rejected key", async () => {
    fetchMock.mockImplementation(async () => new Response("bad key", { status: 403 }));
    const { GeminiError } = await import("@/lib/gemini");
    const err = await call().catch((e) => e);
    expect(err).toBeInstanceOf(GeminiError);
    expect(err.status).toBe(403);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("gives up after every model fails", async () => {
    fetchMock.mockImplementation(async () => new Response("down", { status: 500 }));
    await expect(call()).rejects.toThrow(/Gemini 500/);
  });

  it("throws when no API key is set", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    await expect(call()).rejects.toThrow(/GEMINI_API_KEY/);
  });
});
