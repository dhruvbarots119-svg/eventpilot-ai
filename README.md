# EventPilot AI ✈️

**Plan any event with three AI agents that check each other's work, then keep refining it in a real planning workspace.**

Describe your event (type, date, ₹ budget, guests, plus optional city, timing, venue, food and priorities). Three Gemini-powered agents plan it, build it and hunt for mistakes, with deterministic code checks underneath so the budget always adds up to the rupee and no date is ever in the past. The plan is saved to a workspace where you can edit everything, ask the agents for changes in plain English, and export it.

**Live demo:** https://eventpilot-ai-sandy.vercel.app

![Event workspace overview](docs/screenshots/03-overview.png)

---

## Features

**Planning**
- **3-agent pipeline** (Mastermind → Workhorse → Devil's Advocate) streaming live from one API route, with at most 2 revision rounds
- **Live agent timeline** showing every issue caught, who caught it (code check or Devil's Advocate), the fix, and whether the fix was verified
- **Rich brief**: city, guest arrival time (anchors the event-day run of show), indoor/outdoor, veg / non-veg / Jain food, priorities that get a larger budget share, and free-text notes
- **Presets** for a wedding, a corporate offsite and a kid's birthday

**Workspace** (one per saved event)
- **Overview**: countdown, budget per guest, checklist progress, budget donut, next 5 tasks, event-day run of show, logistics estimates (tables, chairs, servings, water, staff, restrooms, parking, security, tent area) and Mastermind's brief
- **Schedule**: list grouped by day with inline add / edit / delete, plus a **run-of-show** Gantt chart for the event day and lead-up milestones
- **Budget**: edit any line; an over / under banner offers "take from Contingency" or a proportional rebalance that keeps the total exact
- **Checklist**: open / done / all, priority filter, search, groups for overdue / next 7 days / later, inline editing
- **Plan health**: the same code checks re-run on every edit, with one-click **auto-fix**
- **Refine with AI**: type a change ("move ₹50,000 from decor to food", "make it eco-friendly"); Workhorse revises it and Devil's Advocate + code checks review it again. Ticked tasks carry over
- **Agent log**: the original run and every refinement, step by step

**Sharing and export**
- **PDF** report, **CSV** (schedule, budget, checklist), **calendar (.ics)** with schedule blocks and open tasks, and print styles
- **Share links**: the whole plan is compressed into the URL hash (nothing is stored on a server); the recipient sees a read-only view and can save a copy
- **My events** dashboard with search, sort, progress and overdue counts; duplicate and delete with undo

**Quality**
- Light / dark / system theme, keyboard-accessible menus and dialogs, reduced-motion support, mobile layouts
- Input validation with zod on the server, per-IP rate limiting, and the model call is cancelled when the browser disconnects
- 30 Vitest tests: code checks, repair, the agent loop catching and fixing a broken plan, refinement, API validation and rate limiting, exports, Google Calendar links, share links, and a Testing Library test of the form's labels and errors; GitHub Actions CI runs lint, typecheck, tests and build
- **Demo mode** when no API key is set: rule-based stand-ins for the agents, so everything works offline

## The problem

Planning an event means juggling a schedule, a budget and a task list, and mistakes are easy to miss: a budget that doesn't add up, a deadline that has already passed, no parking for 200 guests. EventPilot AI has three agents split the work and check each other, with deterministic code checks underneath for the rules that must never be wrong.

## Google services used

| Service | Where |
|---|---|
| **Gemini API** | All three agents (Mastermind, Workhorse, Devil's Advocate) use Gemini with structured JSON output (`responseSchema`), with automatic fallback across Gemini models when one is overloaded (`src/lib/gemini.ts`) |
| **Google Calendar** | "Add to Google Calendar" link on every schedule block (`googleCalendarUrl` in `src/lib/export.ts`) |
| **Calendar (.ics)** | Whole-plan calendar file that imports into Google Calendar |
| **Google Fonts** | Geist and Geist Mono via `next/font/google`, self-hosted at build time |

## Security

- The Gemini key is read only on the server (`src/lib/gemini.ts`, `src/lib/server/*` import `server-only`) and is never sent to the browser; only `.env.example` is committed.
- Every API input is validated with zod, with length limits on all text (`src/lib/schema.ts`).
- Per-IP rate limiting on `/api/plan` and `/api/refine`.
- Model output is rendered as plain React text, never as HTML; CSV export guards against spreadsheet formula injection.
- Security headers on every response: Content-Security-Policy, X-Frame-Options `DENY`, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, HSTS (`next.config.ts`).
- `npm audit`: 0 vulnerabilities.

## Accessibility

- Semantic landmarks, `lang="en-IN"`, every input labelled, errors linked to fields.
- The agent timeline is an `aria-live="polite"` region, so screen readers hear each step.
- Full keyboard use: menus, dialogs (focus trap, Escape), tabs; visible focus rings.
- Budget chart has a full text legend with amounts and percentages, plus an editable table.
- Light/dark themes with AA contrast; `prefers-reduced-motion` respected.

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

**Refine with AI** (`POST /api/refine`) reuses the same loop: your request becomes issue `USER-1`, Workhorse applies it to the current plan, and the review rounds then verify both your change and every rule. A request the agents can't satisfy is marked *unresolved* rather than silently dropped.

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

## Screenshots

> Taken in **demo mode** (no API key), where the agents are rule-based stand-ins. With `GEMINI_API_KEY` set, the same UI shows Gemini's output.

| New plan | Agents running |
|---|---|
| ![New plan form](docs/screenshots/01-new-plan.png) | ![Agents running](docs/screenshots/02-agents-running.png) |

| Run of show | Budget editing with live checks |
|---|---|
| ![Run of show](docs/screenshots/05-run-of-show.png) | ![Budget editing](docs/screenshots/06-budget-edit.png) |

| Refine with AI | Agent log |
|---|---|
| ![Refine with AI](docs/screenshots/08-refine.png) | ![Agent log](docs/screenshots/09-agent-log.png) |

| Schedule | Checklist |
|---|---|
| ![Schedule](docs/screenshots/04-schedule.png) | ![Checklist](docs/screenshots/07-checklist.png) |

| My events | Dark mode |
|---|---|
| ![My events](docs/screenshots/10-dashboard.png) | ![Dark mode](docs/screenshots/11-dark.png) |

| Mobile form | Mobile workspace |
|---|---|
| <img src="docs/screenshots/12-mobile-form.png" width="280" alt="Mobile form"> | <img src="docs/screenshots/13-mobile-workspace.png" width="280" alt="Mobile workspace"> |

## Run locally

```bash
git clone https://github.com/dhruvbarots119-svg/eventpilot-ai.git
cd eventpilot-ai
npm install
cp .env.example .env.local   # then put your key in GEMINI_API_KEY
npm run dev
```

Open http://localhost:3000. Get a free Gemini API key at https://aistudio.google.com/apikey.

```bash
npm test            # unit tests
npm run lint
npm run typecheck
npm run build
```

### Environment variables

| Name | Required | Description |
|---|---|---|
| `GEMINI_API_KEY` | for live AI | Google Gemini API key. If it isn't set, the app runs in demo mode. |
| `GEMINI_MODEL` | no | Model id. Defaults to `gemini-flash-latest`, then `gemini-3.5-flash` and `gemini-flash-lite-latest` if a model is missing or overloaded. |
| `RATE_LIMIT_PER_10_MIN` | no | Plan + refine requests allowed per IP every 10 minutes. Defaults to 10 with a key, 60 in demo mode. In-memory, so it is per server instance. |
| `DEMO_DELAY_MS` | no | Delay per demo-agent step, so the timeline is watchable. Defaults to 900. |

## Deploy on Vercel

1. Import the repo on [vercel.com/new](https://vercel.com/new); the framework is detected as Next.js.
2. Add `GEMINI_API_KEY` under **Settings → Environment Variables**, then redeploy.

The API routes set `maxDuration = 300` because a full run makes up to 7 model calls.

**Data and privacy:** saved events live in your browser's localStorage. The server only sees the details of a plan while it is being generated or refined, and stores nothing.

## Project structure

```
src/
  app/
    page.tsx                  # new plan
    events/page.tsx           # My events dashboard
    event/[id]/page.tsx       # event workspace
    share/page.tsx            # read-only shared plan
    api/plan/route.ts         # validate → rate-limit → run pipeline → stream NDJSON
    api/refine/route.ts       # same loop, starting from an existing plan + your request
  components/
    NewPlan.tsx               # form, presets, live run
    Timeline.tsx              # agent timeline with issues + fixes
    workspace/                # Overview, Schedule, Budget, Checklist, Agent log, Refine sheet
    EventsDashboard.tsx, SharedPlan.tsx
    ui.tsx, overlays.tsx      # design-system primitives, toasts, menus, dialogs
  lib/
    pipeline.ts               # Mastermind → Workhorse → Devil's Advocate loop (max 2 revisions)
    agents.ts, gemini.ts      # prompts, JSON schemas, Gemini REST client with retries + model fallback
    checks.ts                 # deterministic code checks + repair
    schema.ts                 # zod validation for API input
    server/run-stream.ts      # streaming, rate limiting, abort handling
    demo.ts                   # offline rule-based agents
    store.ts, share.ts        # localStorage store, share links
    export.ts, pdf.ts         # CSV, ICS, PDF
    logistics.ts              # guest-count rules of thumb
tests/                        # Vitest
```

## Tech

Next.js 16 (App Router, Cache Components) · Gemini API · Google Calendar · Google Fonts · React 19 · TypeScript · Tailwind CSS 4 · Gemini API (structured JSON output) · zod · jsPDF · lz-string · Vitest · GitHub Actions · Vercel

## License

MIT, see [LICENSE](LICENSE).
