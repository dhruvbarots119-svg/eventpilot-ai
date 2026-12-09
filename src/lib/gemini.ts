// Minimal Gemini REST client with structured JSON output.
// Docs: https://ai.google.dev/api/generate-content

const API = "https://generativelanguage.googleapis.com/v1beta/models";

// `gemini-flash-latest` always points at Google's current Flash model.
// Override with GEMINI_MODEL; if a model 404s we fall back down this list. Any failed call (overload, timeout, bad JSON) is retried on the next model.
const MODELS = [...new Set([process.env.GEMINI_MODEL, "gemini-3.5-flash", "gemini-flash-latest", "gemini-flash-lite-latest"].filter(Boolean))] as string[];
let activeModel = 0;
/** Enough tries to ride out a short overload burst on every model. */
const MAX_ATTEMPTS = MODELS.length * 2 + 1;
const RETRY_BASE_MS = Number(process.env.GEMINI_RETRY_MS ?? 800);
/** The Gemini model currently in use (sticky after the first success). */
export const geminiModel = () => MODELS[activeModel];

// Gemini's responseSchema uses an OpenAPI subset with upper-case type names.
export type GSchema =
  | { type: "STRING"; enum?: string[]; description?: string }
  | { type: "INTEGER" | "NUMBER" | "BOOLEAN"; description?: string }
  | { type: "ARRAY"; items: GSchema; description?: string }
  | {
      type: "OBJECT";
      properties: Record<string, GSchema>;
      required?: string[];
      propertyOrdering?: string[];
      description?: string;
    };

/** Typed Gemini failure. `retryable` errors (429, 5xx, timeout, malformed JSON) rotate to the next model. */
export class GeminiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly retryable = false,
  ) {
    super(message);
    this.name = "GeminiError";
  }
}

/** Removes Markdown code fences some models wrap around JSON. */
function stripFences(text: string) {
  return text.replace(/^\s*```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "");
}

/**
 * Calls Gemini with structured output (`responseSchema`) and returns parsed JSON.
 * Retries retryable failures across the model list; throws {@link GeminiError}.
 */
export async function geminiJSON<T>(opts: {
  system: string;
  prompt: string;
  schema: GSchema;
  temperature?: number;
  signal?: AbortSignal;
}): Promise<T> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new GeminiError("GEMINI_API_KEY is not set");

  const body = {
    systemInstruction: { parts: [{ text: opts.system }] },
    contents: [{ role: "user", parts: [{ text: opts.prompt }] }],
    generationConfig: {
      temperature: opts.temperature ?? 0.4,
      responseMimeType: "application/json",
      responseSchema: opts.schema,
    },
  };

  let lastErr: unknown;
  let model = activeModel;
  let wait = 0;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    try {
      const res = await fetch(`${API}/${MODELS[model]}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify(body),
        signal: opts.signal ? AbortSignal.any([opts.signal, AbortSignal.timeout(45_000)]) : AbortSignal.timeout(45_000),
      });
      if (!res.ok) {
        const text = await res.text();
        if (res.status === 404 && model < MODELS.length - 1) {
          activeModel = ++model;
          attempt--;
          continue;
        }
        // 4xx other than rate limits will not get better on retry
        if (res.status !== 429 && res.status < 500)
          throw new GeminiError(`Gemini ${res.status}: ${text.slice(0, 300)}`, res.status);
        const ra = Number(res.headers.get("retry-after"));
        if (ra > 0) wait = Math.min(ra * 1000, 10_000);
        throw new GeminiError(`Gemini ${res.status}: ${text.slice(0, 300)}`, res.status, true);
      }
      const json = await res.json();
      const text: string | undefined = json?.candidates?.[0]?.content?.parts
        ?.map((p: { text?: string }) => p.text ?? "")
        .join("");
      if (!text) throw new GeminiError("Gemini returned no content", res.status, true);
      let out: T;
      try {
        out = JSON.parse(stripFences(text)) as T;
      } catch {
        throw new GeminiError("Gemini returned malformed JSON", res.status, true);
      }
      activeModel = model; // stick with a model that answers
      return out;
    } catch (e) {
      lastErr = e;
      if ((e instanceof GeminiError && !e.retryable) || opts.signal?.aborted) throw e;
      // Overloaded, rate-limited, timed out or bad JSON: retry on the next model.
      model = (model + 1) % MODELS.length;
      // Exponential backoff with jitter (or the server's Retry-After), capped at 10 s.
      const backoff = wait || Math.min(RETRY_BASE_MS * 2 ** attempt, 10_000) * (0.75 + Math.random() * 0.5);
      wait = 0;
      await new Promise((r) => setTimeout(r, backoff));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}
