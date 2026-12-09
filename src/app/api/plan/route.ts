import { geminiAgents } from "@/lib/agents";
import { addDays, diffDays, isDate, serverToday } from "@/lib/dates";
import { demoAgents } from "@/lib/demo";
import { geminiModel } from "@/lib/gemini";
import { runPipeline } from "@/lib/pipeline";
import type { EventInput, StreamEvent } from "@/lib/types";

export const maxDuration = 300; // up to 7 model calls

function bad(message: string) {
  return Response.json({ error: message }, { status: 400 });
}

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return bad("Invalid JSON body.");
  }

  const eventType = String(body.eventType ?? "").trim().slice(0, 60);
  const eventDate = String(body.eventDate ?? "");
  const budget = Math.round(Number(body.budget));
  const guests = Math.round(Number(body.guests));

  // Trust the browser's local date (users are mostly in IST), but only within a day of the server's.
  const server = serverToday();
  const clientToday = String(body.today ?? "");
  const today = isDate(clientToday) && Math.abs(diffDays(server, clientToday)) <= 1 ? clientToday : server;

  if (!eventType) return bad("Event type is required.");
  if (!isDate(eventDate)) return bad("Event date must be a valid date (YYYY-MM-DD).");
  if (eventDate < today) return bad(`Event date ${eventDate} is in the past.`);
  if (eventDate > addDays(today, 730)) return bad("Event date must be within the next 2 years.");
  if (!Number.isFinite(budget) || budget < 1000) return bad("Budget must be at least ₹1,000.");
  if (budget > 1_000_000_000) return bad("Budget must be at most ₹100 crore.");
  if (!Number.isFinite(guests) || guests < 1) return bad("Number of guests must be at least 1.");
  if (guests > 100_000) return bad("Number of guests must be at most 1,00,000.");

  const input: EventInput = { eventType, eventDate, budget, guests, today };
  const live = Boolean(process.env.GEMINI_API_KEY);
  const agents = live ? geminiAgents : demoAgents;

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (e: StreamEvent) => controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
      try {
        await runPipeline(input, agents, live ? "gemini" : "demo", live ? geminiModel() : undefined, emit);
      } catch (e) {
        emit({ type: "error", message: (e as Error).message || "Something went wrong." });
      } finally {
        controller.close();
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

export async function GET() {
  return Response.json({ mode: process.env.GEMINI_API_KEY ? "gemini" : "demo" });
}
