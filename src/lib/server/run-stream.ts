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

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

// ---------- Streaming ----------

export function streamRun(req: Request, input: EventInput, refine?: RefineRequest) {
  const live = Boolean(process.env.GEMINI_API_KEY);
  const signal = req.signal;
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let open = true;
      const emit = (e: StreamEvent) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
        } catch {
          open = false;
        }
      };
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
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    },
  });
}

function friendly(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  if (/Gemini 4(01|03)/.test(msg)) return "The Gemini API key was rejected. Check GEMINI_API_KEY in your deployment settings.";
  if (/Gemini 429/.test(msg)) return "Gemini rate limit reached. Please wait a minute and try again.";
  if (/Gemini (503|500)/.test(msg)) return "Gemini is overloaded right now (all models busy). Please try again in a minute.";
  if (/timeout|aborted/i.test(msg)) return "The AI took too long to respond. Please try again.";
  return msg || "Something went wrong.";
}
