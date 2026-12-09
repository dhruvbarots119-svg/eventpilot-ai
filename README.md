# EventPilot AI ✈️

**Plan any event with three AI agents that check each other's work.**

Enter an event type, date, budget (₹) and guest count. Three Gemini-powered agents plan it, build it, and hunt for mistakes, with deterministic code checks underneath so the budget always adds up and no date is ever in the past.

**Live demo:** https://eventpilot-ai-sandy.vercel.app

![EventPilot AI: form, live agent timeline and final plan](docs/screenshots/03-full-result.png)

---

## Features

- **3-agent pipeline** (Mastermind → Workhorse → Devil's Advocate) running in sequence in one streaming API route
- **Live agent timeline**: each agent's step appears as it happens, including every issue Devil's Advocate caught, the fix Workhorse made, and whether the fix was verified
- **Code checks** for budget sum, date ranges, time overlaps and guest-count items, plus a deterministic repair step as a final safety net
- **Final plan**: schedule table, budget bar chart in ₹, checklist with checkboxes (saved in your browser)
- **Download as PDF**: schedule, budget with bars, checklist with tick state, and the issues log
- Clean, mobile-friendly UI (Next.js App Router + Tailwind CSS)
- **Demo mode** when no API key is set: a rule-based offline stand-in for the agents, so the UI still works

## How it works

```mermaid
flowchart TD
    U([User: event type, date, budget ₹, guests]) --> API[/POST /api/plan  ·  NDJSON stream/]
    API --> M

    M["🧠 <b>Mastermind</b><br/>breaks the event into tasks<br/>(schedule · budget split · checklist)<br/>and assigns them to Workhorse"]
    M --> W

    W["🛠️ <b>Workhorse</b><br/>produces strict JSON:<br/>schedule time blocks · budget by category in ₹ · checklist with due dates"]
    W --> R

    subgraph R [" Review "]
        direction TB
        C["⚙️ <b>Code checks</b><br/>budget sum = total · dates between today and event<br/>end &gt; start · no overlaps · guest-count items"]
        D["😈 <b>Devil's Advocate</b><br/>past dates · missing items for guest count<br/>impossible timings · unrealistic budget"]
        C --> D
    end

    R -->|"issues found<br/>(max 2 rounds)"| W
    R -->|"approved / round limit"| F["✅ <b>Final code validation</b><br/>deterministic auto-repair if anything still fails"]
    F --> OUT([Schedule table · Budget chart · Checklist · PDF])
```

1. **Mastermind** reads the brief and splits it into 5–8 tasks across three deliverables (schedule, budget, checklist), with instructions such as budget percentages, lead times and guest-count needs, all assigned to Workhorse.
2. **Workhorse** turns the tasks into a single strict-JSON plan, enforced by Gemini's `responseSchema`:
   - `schedule`: `{date, start, end, title, owner, notes}` time blocks from today up to the event date
   - `budget`: `{category, amount, notes}` in whole rupees that must sum exactly to the budget
   - `checklist`: `{task, due, category, priority}`
3. **Review round.** The **code checks** run first, then **Devil's Advocate** (Gemini) reviews the plan. It is told what the code already found, so it looks for the problems code can't catch, such as invitations sent too late or a too-short ceremony.
4. If there are issues, they go **back to Workhorse** with ids. Workhorse returns a corrected plan plus a `fixes[]` entry per issue id. The next review **verifies** each fix: code issues by re-running the check, AI issues by asking Devil's Advocate which ids are still open.
5. There are at most **2 revision rounds**, then a final review. If any hard rule still fails, a **deterministic repair** step fixes it (for example, largest-remainder rescaling so the budget sums to the exact rupee) and records what it changed.

Each step streams to the browser as newline-delimited JSON, so the timeline updates live.

### Code checks (`src/lib/checks.ts`)

| Check | Rule |
|---|---|
| Budget total | `sum(amounts) === budget`, whole non-negative rupees |
| Catering line | the budget must have a food/catering line |
| Schedule dates | every block is dated from today to the event date; the event day has blocks |
| Timings | `end > start`; no overlapping blocks on the same day |
| Checklist dates | every due date is from today to the event date |
| Guest-count items | venue + food always; invitations ≥ 10 guests; seating ≥ 30; parking/transport ≥ 100; security & first aid ≥ 150 |
| Input | the event date can't be in the past (checked in the form and again on the server) |

## Screenshots

> These screenshots were taken in **demo mode** (no API key), where the agents are rule-based stand-ins. With `GEMINI_API_KEY` set, the same UI shows Gemini's output.

| Agent timeline: issues caught & fixed | Budget chart |
|---|---|
| ![Timeline](docs/screenshots/04-timeline.png) | ![Budget](docs/screenshots/05-budget.png) |

| Form | Agents running | Mobile |
|---|---|---|
| ![Form](docs/screenshots/01-form.png) | ![Running](docs/screenshots/02-agents-running.png) | ![Mobile](docs/screenshots/07-mobile-result.png) |

## Run locally

```bash
git clone https://github.com/dhruvbarots119-svg/eventpilot-ai.git
cd eventpilot-ai
npm install
cp .env.example .env.local   # then put your key in GEMINI_API_KEY
npm run dev
```

Open http://localhost:3000. Get a free Gemini API key at https://aistudio.google.com/apikey.

### Environment variables

| Name | Required | Description |
|---|---|---|
| `GEMINI_API_KEY` | for live AI | Google Gemini API key. If it isn't set, the app runs in demo mode. |
| `GEMINI_MODEL` | no | Model id. Defaults to `gemini-flash-latest`, with a fallback to `gemini-2.5-flash` if that model is not found. |

## Deploy on Vercel

1. Import the repo on [vercel.com/new](https://vercel.com/new); the framework is detected as Next.js.
2. Add `GEMINI_API_KEY` under **Settings → Environment Variables**, then redeploy.

The API route sets `maxDuration = 300` because a full run makes up to 7 model calls.

## Project structure

```
src/
  app/
    page.tsx              # shell (header/footer)
    api/plan/route.ts     # validates input, runs the pipeline, streams NDJSON
  components/
    Planner.tsx           # form, stream reader, results layout
    Timeline.tsx          # live agent timeline with issues + fixes
    Results.tsx           # schedule table, budget chart, checklist
  lib/
    pipeline.ts           # Mastermind → Workhorse → Devil's Advocate loop (max 2 revisions)
    agents.ts             # Gemini prompts + JSON response schemas for the 3 agents
    gemini.ts             # Gemini REST client (structured output, retries, model fallback)
    checks.ts             # deterministic code checks + repair
    demo.ts               # offline rule-based agents (demo mode)
    pdf.ts                # jsPDF export
```

## Tech

Next.js 16 (App Router) · React 19 · Tailwind CSS 4 · Gemini API (structured JSON output) · jsPDF + jspdf-autotable · Vercel
