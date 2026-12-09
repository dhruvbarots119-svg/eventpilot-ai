"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { addDays, diffDays, formatDate } from "@/lib/dates";
import type { Brief, EventInput, Issue, Plan, RunMeta, Step, StreamEvent } from "@/lib/types";
import { BudgetChart, Checklist, ScheduleTable } from "./Results";
import { Timeline } from "./Timeline";
import { AGENTS, Card, CardHeader, CheckIcon, Spinner, inr } from "./ui";

const EVENT_TYPES = ["Wedding", "Engagement", "Birthday Party", "Corporate Conference", "Product Launch", "Diwali Party", "Baby Shower", "College Fest", "Reunion"];

type Result = { plan: Plan; brief: Brief; issues: Issue[]; meta: RunMeta };

const localToday = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD in the user's timezone
const noSubscribe = () => () => {};

function hash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

function lakh(n: number) {
  if (n >= 1e7) return `${+(n / 1e7).toFixed(2)} crore`;
  if (n >= 1e5) return `${+(n / 1e5).toFixed(2)} lakh`;
  return "";
}

export default function Planner() {
  // Empty on the server, the user's local date in the browser.
  const today = useSyncExternalStore(noSubscribe, localToday, () => "");
  const [typeChoice, setTypeChoice] = useState("Wedding");
  const [customType, setCustomType] = useState("");
  const [pickedDate, setEventDate] = useState("");
  const eventDate = pickedDate || (today ? addDays(today, 45) : "");
  const [budget, setBudget] = useState("500000");
  const [guests, setGuests] = useState("150");
  const [mode, setMode] = useState<"gemini" | "demo" | null>(null);

  const [running, setRunning] = useState(false);
  const [steps, setSteps] = useState<Step[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [input, setInput] = useState<EventInput | null>(null);
  const [error, setError] = useState("");
  const [pdfBusy, setPdfBusy] = useState(false);
  const resultsRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    fetch("/api/plan")
      .then((r) => r.json())
      .then((d) => setMode(d.mode))
      .catch(() => {});
  }, []);

  const eventType = typeChoice === "Other" ? customType.trim() : typeChoice;
  const budgetNum = Number(budget);
  const guestsNum = Number(guests);
  const formError =
    !eventType ? "Enter an event type." :
    !eventDate ? "Pick an event date." :
    today && eventDate < today ? "The event date can't be in the past." :
    !(budgetNum >= 1000) ? "Budget must be at least ₹1,000." :
    !(guestsNum >= 1) ? "Add at least 1 guest." : "";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (formError || running) return;
    const body: EventInput = { eventType, eventDate, budget: Math.round(budgetNum), guests: Math.round(guestsNum), today: localToday() };
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setRunning(true);
    setSteps([]);
    setResult(null);
    setError("");
    setInput(body);
    setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);

    try {
      const res = await fetch("/api/plan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: ctrl.signal });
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
        let nl;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line) continue;
          const ev = JSON.parse(line) as StreamEvent;
          if (ev.type === "step") {
            setSteps((prev) => {
              const i = prev.findIndex((s) => s.id === ev.step.id);
              if (i < 0) return [...prev, ev.step];
              const next = [...prev];
              next[i] = ev.step;
              return next;
            });
          } else if (ev.type === "result") {
            setResult({ plan: ev.plan, brief: ev.brief, issues: ev.issues, meta: ev.meta });
          } else if (ev.type === "error") {
            setError(ev.message);
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") setError((err as Error).message);
    } finally {
      setRunning(false);
    }
  }

  const storageKey = result ? `eventpilot-check-${hash(JSON.stringify(result.plan.checklist))}` : "";

  async function pdf() {
    if (!result || !input) return;
    setPdfBusy(true);
    try {
      const { downloadPdf } = await import("@/lib/pdf");
      let done: Record<number, boolean> = {};
      try {
        done = JSON.parse(localStorage.getItem(storageKey) || "{}");
      } catch {}
      await downloadPdf({ input, plan: result.plan, issues: result.issues, meta: result.meta, done });
    } finally {
      setPdfBusy(false);
    }
  }

  const fixedCount = result?.issues.filter((i) => i.status === "fixed" || i.status === "auto-fixed").length ?? 0;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-20 sm:px-6">
      {/* Hero */}
      <section className="pt-10 pb-8 sm:pt-14">
        <div className="flex flex-wrap items-center gap-2">
          {mode && (
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${mode === "gemini" ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-amber-50 text-amber-800 ring-amber-200"}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${mode === "gemini" ? "bg-emerald-500" : "bg-amber-500"}`} />
              {mode === "gemini" ? "Live · Gemini agents" : "Demo mode · add GEMINI_API_KEY for live AI"}
            </span>
          )}
        </div>
        <h1 className="mt-4 max-w-3xl text-3xl font-semibold tracking-tight text-slate-900 sm:text-5xl">
          Plan any event with three AI agents that <span className="text-indigo-600">check each other’s work</span>.
        </h1>
        <p className="mt-4 max-w-2xl text-base text-slate-600 sm:text-lg">
          Mastermind plans, Workhorse builds the schedule, budget and checklist, and Devil’s Advocate hunts for mistakes and sends them back, with code checks so the numbers always add up.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-2 text-sm">
          {(["mastermind", "workhorse", "devil"] as const).map((k, i) => (
            <span key={k} className="flex items-center gap-2">
              <span className={`inline-flex items-center gap-2 rounded-full bg-white py-1 pl-1 pr-3 ring-1 ${AGENTS[k].ring}`}>
                <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-white ${AGENTS[k].dot}`}>{AGENTS[k].initials}</span>
                <span className="font-medium text-slate-800">{AGENTS[k].name}</span>
              </span>
              {i < 2 && <span className="text-slate-400">→</span>}
            </span>
          ))}
          <span className="text-slate-400">↺ up to 2 fix rounds</span>
        </div>
      </section>

      {/* Form */}
      <Card>
        <form onSubmit={submit} className="grid gap-5 p-5 sm:grid-cols-2 lg:grid-cols-4 sm:p-6" noValidate>
          <div className="sm:col-span-2 lg:col-span-1">
            <label htmlFor="type" className="text-sm font-medium text-slate-700">Event type</label>
            <select id="type" value={typeChoice} onChange={(e) => setTypeChoice(e.target.value)} className="field mt-1.5">
              {EVENT_TYPES.map((t) => <option key={t}>{t}</option>)}
              <option value="Other">Other…</option>
            </select>
            {typeChoice === "Other" && (
              <input aria-label="Custom event type" value={customType} onChange={(e) => setCustomType(e.target.value)} placeholder="e.g. Housewarming" maxLength={60} className="field mt-2" />
            )}
          </div>
          <div>
            <label htmlFor="date" className="text-sm font-medium text-slate-700">Event date</label>
            <input id="date" type="date" value={eventDate} min={today} onChange={(e) => setEventDate(e.target.value)} className="field mt-1.5" />
            <p className="mt-1 text-xs text-slate-500">{eventDate && today && eventDate >= today ? `${diffDays(today, eventDate)} days from today` : " "}</p>
          </div>
          <div>
            <label htmlFor="budget" className="text-sm font-medium text-slate-700">Budget</label>
            <div className="relative mt-1.5">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-500">₹</span>
              <input id="budget" inputMode="numeric" value={budget} onChange={(e) => setBudget(e.target.value.replace(/[^\d]/g, ""))} className="field pl-7 tabular-nums" />
            </div>
            <p className="mt-1 text-xs text-slate-500">{budgetNum ? `${inr(budgetNum)} ${lakh(budgetNum) && `· ${lakh(budgetNum)}`}` : " "}</p>
          </div>
          <div>
            <label htmlFor="guests" className="text-sm font-medium text-slate-700">Number of guests</label>
            <input id="guests" inputMode="numeric" value={guests} onChange={(e) => setGuests(e.target.value.replace(/[^\d]/g, ""))} className="field mt-1.5 tabular-nums" />
            <p className="mt-1 text-xs text-slate-500">{budgetNum && guestsNum ? `≈ ${inr(budgetNum / guestsNum)} per guest` : " "}</p>
          </div>
          <div className="flex flex-col-reverse items-stretch gap-3 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between lg:col-span-4">
            <p className={`text-sm ${formError ? "text-rose-600" : "text-slate-500"}`}>{formError || "Takes about 20–60 seconds with live agents."}</p>
            <button type="submit" disabled={!!formError || running} className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-50">
              {running ? <><Spinner /> Agents working…</> : "Plan my event"}
            </button>
          </div>
        </form>
      </Card>

      {/* Run */}
      <div ref={resultsRef} className="scroll-mt-6">
        {(running || steps.length > 0 || error) && (
          <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <Card className="min-w-0 self-start">
              <CardHeader title="Agent timeline" subtitle="Every step, every issue caught and how it was fixed" right={running ? <Spinner className="h-5 w-5 text-indigo-600" /> : null} />
              <div className="p-5">
                <Timeline steps={steps} running={running} />
                {error && <p className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700 ring-1 ring-rose-200">{error}</p>}
              </div>
            </Card>

            <div className="min-w-0 space-y-6">
              {!result && running && (
                <Card className="p-6">
                  <div className="space-y-3 animate-pulse">
                    <div className="h-4 w-1/3 rounded bg-slate-200" />
                    <div className="h-3 w-full rounded bg-slate-100" />
                    <div className="h-3 w-5/6 rounded bg-slate-100" />
                    <div className="h-3 w-2/3 rounded bg-slate-100" />
                  </div>
                  <p className="mt-4 text-sm text-slate-500">Your plan appears here once Devil’s Advocate signs off.</p>
                </Card>
              )}

              {result && input && (
                <>
                  <Card className="p-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-indigo-600">Final plan</p>
                        <h2 className="mt-1 text-xl font-semibold text-slate-900">{input.eventType} · {formatDate(input.eventDate)}</h2>
                        <p className="mt-1 text-sm text-slate-600">{result.brief.summary}</p>
                      </div>
                      <button onClick={pdf} disabled={pdfBusy} className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-sm hover:bg-slate-50 disabled:opacity-60">
                        {pdfBusy ? <Spinner /> : (
                          <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden><path d="M10 2a1 1 0 0 1 1 1v7.6l2.3-2.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.4L9 10.6V3a1 1 0 0 1 1-1ZM4 15a1 1 0 0 1 1 1v1h10v-1a1 1 0 1 1 2 0v2a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-2a1 1 0 0 1 1-1Z" /></svg>
                        )}
                        Download PDF
                      </button>
                    </div>
                    <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {[
                        ["Budget", inr(input.budget)],
                        ["Guests", input.guests.toLocaleString("en-IN")],
                        ["Days to go", String(diffDays(input.today, input.eventDate))],
                        ["Issues fixed", `${fixedCount} / ${result.issues.length}`],
                      ].map(([k, v]) => (
                        <div key={k} className="rounded-xl bg-slate-50 px-3 py-2.5">
                          <dt className="text-xs text-slate-500">{k}</dt>
                          <dd className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900">{v}</dd>
                        </div>
                      ))}
                    </dl>
                    {result.meta.approved ? (
                      <p className="mt-4 flex items-center gap-1.5 text-sm text-emerald-700"><CheckIcon /> Approved by Devil’s Advocate after {result.meta.revisionRounds} revision round(s); all code checks pass.</p>
                    ) : (
                      <p className="mt-4 text-sm text-amber-700">Revision limit reached; the hard rules are enforced by code checks, and any remaining notes are listed in the timeline.</p>
                    )}
                  </Card>

                  <Card>
                    <CardHeader title="Schedule" subtitle={`${result.plan.schedule.length} time blocks from ${formatDate(input.today)} to the event`} />
                    <ScheduleTable plan={result.plan} />
                  </Card>

                  <Card>
                    <CardHeader title="Budget split" subtitle="By category, in ₹" />
                    <BudgetChart plan={result.plan} budget={input.budget} />
                  </Card>

                  <Card>
                    <CardHeader title="Checklist" subtitle="Tick tasks off; progress is saved in this browser" />
                    <Checklist key={storageKey} plan={result.plan} storageKey={storageKey} />
                  </Card>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
