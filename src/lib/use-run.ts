"use client";

import { useCallback, useRef, useState } from "react";
import type { RunResult, Step, StreamEvent } from "./types";

/** Parses one Server-Sent Events frame (`event:` + `data:` lines) into a stream event. */
export function parseSseFrame(frame: string): StreamEvent | null {
  const data = frame
    .split("\n")
    .filter((l) => l.startsWith("data:"))
    .map((l) => l.slice(5).trimStart())
    .join("\n");
  return data ? (JSON.parse(data) as StreamEvent) : null;
}

/** Calls a streaming agent endpoint and tracks the live timeline. */
export function useAgentRun() {
  const [steps, setSteps] = useState<Step[]>([]);
  const [result, setResult] = useState<RunResult | null>(null);
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setRunning(false);
  }, []);

  const reset = useCallback(() => {
    cancel();
    setSteps([]);
    setResult(null);
    setError("");
  }, [cancel]);

  const start = useCallback(async (url: string, body: unknown): Promise<{ result: RunResult; steps: Step[] } | null> => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setRunning(true);
    setSteps([]);
    setResult(null);
    setError("");
    let all: Step[] = [];
    let final: RunResult | null = null;

    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: ctrl.signal });
      if (!res.ok || !res.body) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || `Request failed (${res.status})`);
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let sep;
        while ((sep = buf.indexOf("\n\n")) >= 0) {
          const ev = parseSseFrame(buf.slice(0, sep));
          buf = buf.slice(sep + 2);
          if (!ev) continue;
          if (ev.type === "step") {
            const i = all.findIndex((s) => s.id === ev.step.id);
            all = i < 0 ? [...all, ev.step] : all.map((s, j) => (j === i ? ev.step : s));
            setSteps(all);
          } else if (ev.type === "result") {
            final = { plan: ev.plan, brief: ev.brief, issues: ev.issues, meta: ev.meta };
            setResult(final);
          } else if (ev.type === "error") {
            throw new Error(ev.message);
          }
        }
      }
      if (!final) throw new Error("The connection closed before the plan was finished. Please try again.");
      return { result: final, steps: all };
    } catch (err) {
      if ((err as Error).name === "AbortError") return null;
      setError((err as Error).message);
      return null;
    } finally {
      if (abortRef.current === ctrl) abortRef.current = null;
      setRunning(false);
    }
  }, []);

  return { steps, result, error, running, start, cancel, reset };
}
