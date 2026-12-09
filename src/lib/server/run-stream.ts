import "server-only";
import { geminiAgents } from "../agents";
import { demoAgents } from "../demo";
import { geminiModel } from "../gemini";
import { AbortedError, runPipeline, type RefineRequest } from "../pipeline";
import type { EventInput, StreamEvent } from "../types";

// ---------- Rate limiting ----------
// Best-effort, per serverless instance. Protects the Gemini quota from accidental hammering;
// put a real limiter (e.g. Vercel Firewall rules or Upstash) in front for hard guarantees.

const WINDOW_MS = 10 * 60_000;
const hits = new Map<string, number[]>();

/** Per-IP sliding-window rate limit (10 min). Returns `retryAfter` seconds when blocked. */
export function rateLimit(req: Request): { ok: true } | { ok: false; retryAfter: number } {
  const live = Boolean(process.env.GEMINI_API_KEY);
  const limit = Number(process.env.RATE_LIMIT_PER_10_MIN ?? (live ? 10 : 60));
  if (!limit) return { ok: true };
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "local";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= limit) return { ok: false, retryAfter: Math.ceil((recent[0] + WINDOW_MS - now) / 1000) };
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear(); // keep memory bounded
  return { ok: true };
}

const MAX_BODY_BYTES = 64 * 1024;

/** Reads a JSON body with a 64 KB cap. Returns null for malformed or oversized bodies. */
export async function readJsonBody(req: Request): Promise<unknown | null> {
  const text = await req.text().catch(() => "");
  if (!text || text.length > MAX_BODY_BYTES) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** JSON response helper that is never cached. */
export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

// ---------- Request dedupe cache ----------
// Identical briefs (same input, same day) within 10 minutes replay the recorded run instead of
// spending another 4-7 Gemini calls. Refine requests are never cached.

const CACHE_TTL_MS = 10 * 60_000;
const cache = new Map<string, { at: number; frames: string[] }>();

/** Stable cache key for a plan request. */
function cacheKey(input: EventInput) {
  return JSON.stringify(Object.keys(input).sort().map((k) => [k, input[k as keyof EventInput]]));
}

/** Clears the dedupe cache (used by tests). */
export function clearRunCache() {
  cache.clear();
}

/** Encodes one stream event as a Server-Sent Events frame. */
export function sseFrame(e: StreamEvent) {
  return `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`;
}

// ---------- Streaming (Server-Sent Events) ----------

/** Runs the agent pipeline and streams every step to the client as SSE. */
export function streamRun(req: Request, input: EventInput, refine?: RefineRequest) {
  const live = Boolean(process.env.GEMINI_API_KEY);
  const signal = req.signal;
  const encoder = new TextEncoder();
  const key = refine ? null : cacheKey(input);
  const hit = key ? cache.get(key) : undefined;
  const fresh = hit && Date.now() - hit.at < CACHE_TTL_MS ? hit : undefined;
  const recorded: string[] = []; // frozen SSE frames (step objects mutate after emit)
  let finished = false;

  const stream = new ReadableStream({
    async start(controller) {
      let open = true;
      const emit = (e: StreamEvent) => {
        const frame = sseFrame(e);
        recorded.push(frame);
        if (e.type === "result") finished = true;
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(frame));
        } catch {
          open = false;
        }
      };
      if (fresh) {
        for (const f of fresh.frames) controller.enqueue(encoder.encode(f));
        controller.close();
        return;
      }
      try {
        await runPipeline(
          input,
          {
            agents: live ? geminiAgents(signal) : demoAgents(),
            mode: live ? "gemini" : "demo",
            model: live ? geminiModel() : undefined,
            emit,
            signal,
          },
          refine,
        );
        if (key && finished) {
          if (cache.size > 50) cache.delete(cache.keys().next().value!);
          cache.set(key, { at: Date.now(), frames: recorded });
        }
      } catch (e) {
        if (!(e instanceof AbortedError)) {
          console.error("[eventpilot] run failed:", e);
          emit({ type: "error", message: friendly(e) });
        }
      } finally {
        open = false;
        try {
          controller.close();
        } catch {}
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "X-Cache": fresh ? "HIT" : "MISS",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    },
  });
}

/** Maps internal errors to short, human messages (never leaks keys or stack traces). */
export function friendly(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  if (/Gemini 4(01|03)/.test(msg)) return "The Gemini API key was rejected. Check GEMINI_API_KEY in your deployment settings.";
  if (/Gemini 429/.test(msg)) return "Gemini rate limit reached. Please wait a minute and try again.";
  if (/Gemini (503|500)/.test(msg)) return "Gemini is overloaded right now (all models busy). Please try again in a minute.";
  if (/timeout|timed out|aborted/i.test(msg)) return "The AI took too long to respond. Please try again.";
  return msg || "Something went wrong.";
}
