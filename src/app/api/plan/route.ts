import { parseEventInput } from "@/lib/schema";
import { json, rateLimit, readJsonBody, streamRun } from "@/lib/server/run-stream";
import { geminiModel } from "@/lib/gemini";

export const maxDuration = 300; // up to 7 model calls

export async function POST(req: Request) {
  const body = await readJsonBody(req);
  if (!body) return json({ error: "Invalid JSON body." }, 400);

  const parsed = parseEventInput(body);
  if (!parsed.ok) return json({ error: parsed.error }, 400);

  const rl = rateLimit(req);
  if (!rl.ok) return json({ error: `Too many plans in a short time. Try again in ${Math.ceil(rl.retryAfter / 60)} min.` }, 429, { "Retry-After": String(rl.retryAfter) });

  return streamRun(req, parsed.data);
}

/** Health / mode probe used by the UI. */
export async function GET() {
  const live = Boolean(process.env.GEMINI_API_KEY);
  return json({ mode: live ? "gemini" : "demo", model: live ? geminiModel() : null });
}
