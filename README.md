# EventPilot AI

[![CI](https://github.com/dhruvbarots119-svg/eventpilot-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/dhruvbarots119-svg/eventpilot-ai/actions/workflows/ci.yml) ![Tests](https://img.shields.io/badge/tests-61%20passing-brightgreen) ![Coverage](https://img.shields.io/badge/coverage-89.7%25%20lines-brightgreen) [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

Plan an event in under a minute. Three AI agents (**Mastermind**, **Workhorse** and **Devil's Advocate**) draft a schedule, a ₹ budget and a checklist, then check each other's work.

**LIVE DEMO: https://eventpilot-ai-sandy.vercel.app** (click **Try a demo** to run a wedding for 150 guests on ₹5,00,000 in one click)

![Home](docs/screenshots/01-desk-light-home.jpg)

## The brief

> Build **EventPilot AI**: the user enters an event type, date, budget (₹) and guest count. Three AI agents plan it:
> **Mastermind** breaks the event into tasks and assigns them; **Workhorse** produces the schedule, the budget split and the checklist as structured data; **Devil's Advocate** reviews the plan for mistakes (budget that doesn't add up, past dates, missing items for the guest count, impossible timings) and sends it back, for at most 2 revision rounds. Add code checks, a live timeline of the agents, results views, a PDF export and a README. Use Google Gemini. Deploy it.

### Requirements checklist

| | Requirement | Where it is met | Evidence |
|---|---|---|---|
| ✅ | Inputs: event type, date, budget ₹, guests | `src/components/NewPlan.tsx`, validated by Zod in `src/lib/schema.ts` | `tests/schema.test.ts`, `tests/edge-cases.test.ts`, `tests/form.test.tsx` |
| ✅ | **Mastermind** breaks the event into tasks | `src/lib/agents/mastermind.ts` | `tests/agents.test.ts` |
| ✅ | **Workhorse** builds schedule, budget, checklist | `src/lib/agents/workhorse.ts` (3 parallel Gemini calls) | `tests/agents.test.ts` |
| ✅ | **Devil's Advocate** reviews and sends back | `src/lib/agents/devilsAdvocate.ts` | `tests/agents.test.ts`, `tests/pipeline.test.ts` |
| ✅ | Max 2 revision rounds | `MAX_REVISIONS = 2` in `src/lib/pipeline.ts` | `tests/pipeline.test.ts`, `tests/edge-cases.test.ts` |
| ✅ | Code checks: budget sum, past dates, guest-count items, timings | `src/lib/checks.ts` | `tests/checks.test.ts` |
| ✅ | Live agent timeline | SSE stream (`src/lib/server/run-stream.ts`) → `src/components/Timeline.tsx` | `tests/api.test.ts`, `tests/stream.test.ts` |
| ✅ | Output: schedule (timed blocks) | `ScheduleTab.tsx`, `Plan.schedule` in `src/lib/types.ts` | `tests/checks.test.ts` |
| ✅ | Output: budget split by category (sums to the rupee) | `BudgetTab.tsx`, `repairPlan` in `src/lib/checks.ts` | `tests/checks.test.ts` |
| ✅ | Output: checklist with due dates | `ChecklistTab.tsx` | `tests/checks.test.ts` |
| ✅ | Results views | `src/components/workspace/*` | screenshots below |
| ✅ | PDF export | `src/lib/pdf.ts` (jsPDF) | Export menu |
| ✅ | Google Gemini | `src/lib/gemini.ts`, structured output for all 3 agents | `tests/gemini.test.ts` |
| ✅ | Deployed | Vercel, link above | |

## Scoring criteria at a glance

| Criterion | Proof |
|---|---|
| **Code quality** | Strict TypeScript, ESLint with 0 errors / 0 warnings, no `any`, JSDoc on exported functions, typed `GeminiError`, one file per agent in `src/lib/agents/`, CI on every push |
| **Security** | Key server-only, Zod on every input, 64 KB body cap, per-IP rate limit, CSP/HSTS headers, CSV injection guard. See [Security](#security) and [SECURITY.md](SECURITY.md) |
| **Efficiency** | SSE streaming (first byte 8 ms), 3 parallel Workhorse calls, 10-minute dedupe cache (5.1 s → 6 ms), lazy-loaded tabs. See [Efficiency](#efficiency) |
| **Testing** | **61 tests, all passing; 89.7% lines / 87.8% statements / 89.3% functions / 75.9% branches.** See [Testing](#testing) |
| **Accessibility** | Skip link, `aria-live` agent timeline, focus management, charts as tables, reduced motion, AA contrast. See [Accessibility](#accessibility) |
| **Google services** | Gemini (structured output), Google Calendar links + .ics, Google Maps, Google Fonts. See [Google services](#google-services) |

## Architecture

```mermaid
flowchart LR
    UI[Next.js UI<br/>NewPlan form] -- POST /api/plan --> API[Route handler<br/>Zod · rate limit · dedupe cache]
    API -- SSE events --> UI
    API --> P[pipeline.ts]
    P --> M[Mastermind]
    P --> W[Workhorse<br/>3 calls in parallel]
    P --> D[Devil's Advocate]
    P --> C[Code checks + repair]
    M & W & D --> G[(Google Gemini<br/>responseSchema JSON)]
    UI --> LS[(localStorage<br/>saved plans)]
    UI --> GC[Google Calendar / Maps links]
```

### The agent loop

```mermaid
flowchart TD
    U([User: event type, date, budget ₹, guests]) --> API[/POST /api/plan  ·  SSE stream/]
    API --> M

    M["<b>Mastermind</b><br/>breaks the event into tasks<br/>(schedule · budget split · checklist)<br/>and assigns them to Workhorse"]
    M --> W

    W["<b>Workhorse</b><br/>produces strict JSON:<br/>schedule time blocks · budget by category in ₹ · checklist with due dates"]
    W --> R

    subgraph R [" Review "]
        direction TB
        C["<b>Code checks</b><br/>budget sum = total · dates between today and event<br/>end &gt; start · no overlaps · guest-count items"]
        D["<b>Devil's Advocate</b><br/>past dates · missing items for guest count<br/>impossible timings · unrealistic budget"]
        C --> D
    end

    R -->|"issues found<br/>(max 2 rounds)"| W
    R -->|"approved / round limit"| F["<b>Final code validation</b><br/>deterministic auto-repair if anything still fails"]
    F --> OUT([Schedule table · Budget chart · Checklist · PDF])
```

## Agents

| Agent | File | Job | Output (Gemini `responseSchema`) |
|---|---|---|---|
| **Mastermind** | `src/lib/agents/mastermind.ts` | Splits the event into 5 to 8 tasks for schedule, budget and checklist, with budget percentages, lead times and guest-count needs | `{ summary, assumptions[], tasks[{id, part, title, instructions}] }` |
| **Workhorse** | `src/lib/agents/workhorse.ts` | First draft: schedule, budget and checklist in **3 parallel calls**. Revisions: one call that fixes every issue id and reports `fixes[]` | `{ schedule[], budget[], checklist[], fixes[] }` |
| **Devil's Advocate** | `src/lib/agents/devilsAdvocate.ts` | Reviews each draft for problems code can't catch (late invitations, unrealistic costs), and verifies earlier fixes by id | `{ issues[{area, severity, message, suggestion}], unresolvedIds[] }` |
| Code checks | `src/lib/checks.ts` | Deterministic rules every round, plus a final auto-repair so hard rules always hold | `Finding[]` |

Model output is never trusted as-is: each agent's JSON goes through a `normalize*` function, then the code checks.

### Code checks (`src/lib/checks.ts`)

| Check | Rule |
|---|---|
| Budget total | `sum(amounts) === budget`, whole non-negative rupees |
| Catering line | the budget must have a food/catering line |
| Schedule dates | every block is dated from today to the event date; the event day has blocks |
| Timings | `end > start`; no overlapping blocks on the same day |
| Checklist dates | every due date is from today to the event date |
| Guest-count items | venue + food always; invitations ≥ 10 guests; seating ≥ 30; parking/transport ≥ 100; security & first aid ≥ 150 |
| Weather backup | outdoor events need a tent / canopy / rain plan on the checklist |
| Food preference | warns if a veg or Jain event mentions meat, fish or eggs ("no chicken" is ignored) |
| Input | the event date can't be in the past or more than 2 years out (checked in the form and again on the server) |

## Google services

| Service | Used for | Code |
|---|---|---|
| **Gemini API** (structured output) | All three agents, with `responseMimeType: application/json` + `responseSchema`, and fallback across `gemini-3.5-flash`, `gemini-flash-latest`, `gemini-flash-lite-latest` | `src/lib/gemini.ts`, `src/lib/agents/*` |
| **Google Calendar** | "Add to Google Calendar" link on every schedule item | `googleCalendarUrl` in `src/lib/export.ts`, used in `ScheduleTab.tsx` |
| **Calendar file (.ics)** | Whole plan (schedule + task due dates) as one file that imports into Google Calendar | `toICS` in `src/lib/export.ts` |
| **Google Maps** | "Find venues on Google Maps" search for the event type and city | `googleMapsSearchUrl` in `src/lib/export.ts`, used in `Overview.tsx` |
| **Google Fonts** | Inter (fallback after the Apple system font), self-hosted by `next/font/google` | `src/app/layout.tsx` |

Saving and sharing: plans are saved in the browser (localStorage), and a share link carries the whole plan compressed in the URL fragment, so no database is needed. We chose this over Firebase Firestore to avoid storing personal event data on a server.

## Security

See [SECURITY.md](SECURITY.md) for the threat model. In short:

- **Key handling:** the Gemini key is server-only, sent in a header, never returned to the browser. No secrets in the repo or git history.
- **Rate limiting:** per-IP, 10 plans per 10 minutes with a live key.
- **Input validation:** Zod on every API input, 64 KB body cap.
- **Output sanitisation:** schema-shaped JSON, normalised, then code-checked; React escapes all text; CSV export guards against formula injection.
- **Headers:** CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`, Referrer-Policy, Permissions-Policy (`next.config.ts`), verified on the live site.

## Accessibility

- **Skip to content** link as the first focusable element.
- **Live timeline:** the agent timeline is an `aria-live="polite"` region, so each agent step is announced.
- **Focus management:** when a plan finishes, focus moves to the event heading in the workspace.
- **Charts as tables:** the budget bar always has a real `<table>` (visible legend table plus a screen-reader table).
- **Reduced motion:** every animation is turned off under `prefers-reduced-motion`; translucency is removed under `prefers-reduced-transparency`.
- Labelled inputs with inline errors (`role="alert"`), keyboard-operable tabs, menus and dialogs, visible focus rings, 44 px touch targets, `lang="en-IN"`, AA contrast in light and dark.

## Testing

**61 tests in 10 files, all passing. Coverage on `src/lib`: 89.7% lines, 87.8% statements, 89.3% functions, 75.9% branches** (thresholds enforced in `vitest.config.mts`).

```bash
npm test             # run the tests
npm run coverage     # tests + coverage report
```

| File | What it covers |
|---|---|
| `tests/agents.test.ts` | Mastermind, Workhorse (3 parallel calls), Devil's Advocate with Gemini mocked; malformed agent JSON |
| `tests/gemini.test.ts` | Structured-output request, key in header, malformed JSON, 503 rotation, 404 fallback, rejected key, total Gemini failure |
| `tests/edge-cases.test.ts` | Past date, date > 2 years, budget 0, 0 / negative guests, 1 guest, 10,000 guests, event tomorrow, the brief's demo |
| `tests/pipeline.test.ts` | The loop catches a broken plan, fixes it, and stops at 2 revisions; refinement |
| `tests/checks.test.ts` | Every code check and the repair step |
| `tests/api.test.ts`, `tests/stream.test.ts` | 400s, oversized body, SSE stream, dedupe cache, rate limit, key never exposed, refine API, friendly errors |
| `tests/export.test.ts`, `tests/schema.test.ts`, `tests/form.test.tsx` | CSV / ICS / Google Calendar, Zod schemas, form labels and errors (jsdom) |

Browser-only modules (`store.ts`, `pdf.ts`, `use-run.ts`) are excluded from coverage and checked in a Playwright walkthrough. CI (GitHub Actions) runs lint, typecheck, tests and build on every push.

## Efficiency

| Technique | Where | Measured |
|---|---|---|
| **Streaming (Server-Sent Events)** | `text/event-stream` from `/api/plan`; first event arrives immediately | First byte in 8 ms (local, demo mode) |
| **Parallel Workhorse** | First draft is 3 concurrent Gemini calls instead of one large one | Cuts the longest step to the slowest single part |
| **Request dedupe cache** | Identical requests within 10 minutes replay the recorded run (`X-Cache: HIT`) | 5.1 s → 6 ms for a repeat request (local, demo mode) |
| **Lazy-loaded results UI** | Schedule, Budget, Checklist, Agent log and Refine load on demand (`next/dynamic`); jsPDF loads only on export | Overview ships first |
| Model fallback | A busy or missing Gemini model rotates to the next one, and the working model is kept | |

A full live Gemini run took 86 s end to end before the parallel Workhorse change (one sequential run, local). Timings vary with Gemini load.

## Screenshots

Taken in demo mode (no API key), where the agents are rule-based stand-ins. With `GEMINI_API_KEY` set, the same UI shows Gemini's output.

| Agents at work | Plan overview |
|---|---|
| ![Agents at work](docs/screenshots/02-desk-light-run.jpg) | ![Overview](docs/screenshots/03-desk-light-overview.jpg) |

| Schedule | Budget |
|---|---|
| ![Schedule](docs/screenshots/04-desk-light-Schedule.jpg) | ![Budget](docs/screenshots/05-desk-light-Budget.jpg) |

| Checklist | Agent log |
|---|---|
| ![Checklist](docs/screenshots/06-desk-light-Checklist.jpg) | ![Agent log](docs/screenshots/07-desk-light-Agentlog.jpg) |

| Dark mode | Mobile | Mobile dark |
|---|---|---|
| ![Dark](docs/screenshots/08-desk-dark-overview.jpg) | <img src="docs/screenshots/09-mob-light-home.jpg" width="240" alt="Mobile home"> | <img src="docs/screenshots/10-mob-dark-overview.jpg" width="240" alt="Mobile overview, dark"> |

## Setup

```bash
git clone https://github.com/dhruvbarots119-svg/eventpilot-ai.git && cd eventpilot-ai
```

```bash
npm install
```

```bash
GEMINI_API_KEY=your-key npm run dev
```

Open http://localhost:3000. Without a key the app runs in demo mode. Get a free key at https://aistudio.google.com/apikey.

| Variable | Required | Description |
|---|---|---|
| `GEMINI_API_KEY` | for live AI | Google Gemini API key. Server-only. |
| `GEMINI_MODEL` | no | Preferred model. Defaults to `gemini-3.5-flash`. |
| `RATE_LIMIT_PER_10_MIN` | no | Requests per IP per 10 minutes. Defaults to 10 with a key, 60 in demo mode. |
| `DEMO_DELAY_MS` | no | Delay per demo-agent step. Defaults to 900. |

## Project structure

```
src/
  app/                  # routes: / · /events · /event/[id] · /share · /api/plan · /api/refine
  components/           # NewPlan, Timeline, workspace/*, ui primitives
  lib/
    agents/             # mastermind.ts · workhorse.ts · devilsAdvocate.ts · prompts.ts · index.ts
    pipeline.ts         # the agent loop (max 2 revisions)
    gemini.ts           # Gemini REST client, structured output, typed errors, model fallback
    checks.ts           # code checks + deterministic repair
    schema.ts           # Zod input validation
    server/run-stream.ts# SSE, rate limit, dedupe cache
    export.ts, pdf.ts   # CSV, ICS, Google Calendar / Maps links, PDF
tests/                  # Vitest
```

## Tech stack

Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS 4 · Google Gemini API · Zod · jsPDF · Vitest + Testing Library · GitHub Actions · Vercel

## License

MIT, see [LICENSE](LICENSE).
