// Minimal Gemini REST client with structured JSON output.
// Docs: https://ai.google.dev/api/generate-content

const API = "https://generativelanguage.googleapis.com/v1beta/models";

// `gemini-flash-latest` always points at Google's current Flash model.
// Override with GEMINI_MODEL; if a model 404s we fall back down this list. Any failed call (overload, timeout, bad JSON) is retried on the next model.
const MODELS = [...new Set([process.env.GEMINI_MODEL, "gemini-3.5-flash", "gemini-flash-latest", "gemini-flash-lite-latest"].filter(Boolean))] as string[];
let activeModel = 0;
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

export class GeminiError extends Error {}

function stripFences(text: string) {
  return text.replace(/^\s*```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "");
}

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
  for (let attempt = 0; attempt < MODELS.length + 1; attempt++) {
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
          throw new GeminiError(`Gemini ${res.status}: ${text.slice(0, 300)}`);
        throw new Error(`Gemini ${res.status}: ${text.slice(0, 300)}`);
      }
      const json = await res.json();
      const text: string | undefined = json?.candidates?.[0]?.content?.parts
        ?.map((p: { text?: string }) => p.text ?? "")
        .join("");
      if (!text) throw new Error("Gemini returned no content");
      const out = JSON.parse(stripFences(text)) as T;
      activeModel = model; // stick with a model that answers
      return out;
    } catch (e) {
      lastErr = e;
      if (e instanceof GeminiError || opts.signal?.aborted) throw e;
      // Overloaded, rate-limited, timed out or bad JSON: retry on the next model.
      model = (model + 1) % MODELS.length;
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}
