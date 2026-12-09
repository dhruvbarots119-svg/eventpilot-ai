import { parseRefine } from "@/lib/schema";
import { json, rateLimit, readJsonBody, streamRun } from "@/lib/server/run-stream";

export const maxDuration = 300;

/** Apply a free-text change to an existing plan, then run the review loop again. */
export async function POST(req: Request) {
  const body = await readJsonBody(req);
  if (!body) return json({ error: "Invalid JSON body." }, 400);

  const parsed = parseRefine(body);
  if (!parsed.ok) return json({ error: parsed.error }, 400);

  const rl = rateLimit(req);
  if (!rl.ok) return json({ error: `Too many requests in a short time. Try again in ${Math.ceil(rl.retryAfter / 60)} min.` }, 429, { "Retry-After": String(rl.retryAfter) });

  const { input, brief, plan, instruction } = parsed.data;
  return streamRun(req, input, { brief, plan, instruction });
}
