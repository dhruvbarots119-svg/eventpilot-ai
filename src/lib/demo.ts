// Offline "demo mode" agents, used only when GEMINI_API_KEY is not set.
// They are simple rule-based planners, clearly labelled as demo in the UI.
// Workhorse's first draft is deliberately naive (fixed lead times, rounded budget lines,
// no guest-scaled items), so the review loop has real problems to catch.

import { addDays, clampDate, diffDays, fromMinutes, toMinutes } from "./dates";
import { GUEST_REQUIREMENTS, inr, repairPlan, type Finding } from "./checks";
import type { Agents, DevilsAdvocateReview } from "./agents";
import type { BudgetItem, ChecklistItem, EventInput, Issue, Plan, ScheduleBlock } from "./types";


type Template = { split: [string, number, string][]; day: [string, string, string, string][]; arrival: number };

const TEMPLATES: Record<string, Template> = {
  wedding: {
    split: [
      ["Venue", 25, "Banquet hall / lawn rental"],
      ["Catering", 35, "Food & beverages"],
      ["Decor & Flowers", 12, "Mandap, stage, florals"],
      ["Photography & Video", 8, "Photo + video team"],
      ["Attire & Makeup", 8, "Outfits, makeup artist"],
      ["Music & Entertainment", 5, "DJ / band"],
      ["Invitations & Stationery", 2, "Cards and e-invites"],
      ["Contingency", 5, "Buffer for surprises"],
    ],
    day: [
      ["09:00", "12:00", "Venue setup & decor check", "Decorator"],
      ["12:00", "15:00", "Bride & groom getting ready", "Makeup artist"],
      ["16:00", "17:30", "Baraat & guest welcome", "Family"],
      ["17:30", "19:30", "Wedding ceremony", "Pandit"],
      ["19:30", "22:30", "Dinner & reception", "Caterer"],
      ["22:30", "23:30", "Send-off & vendor wrap-up", "Event lead"],
    ],
    arrival: 2,
  },
  birthday: {
    split: [
      ["Venue", 20, "Party hall / restaurant"],
      ["Catering", 40, "Food & drinks"],
      ["Decor", 12, "Balloons, theme decor"],
      ["Cake", 6, "Custom cake"],
      ["Entertainment", 10, "DJ / games / host"],
      ["Return Gifts", 5, "Favours"],
      ["Invitations", 2, "E-invites"],
      ["Contingency", 5, "Buffer"],
    ],
    day: [
      ["14:00", "17:00", "Venue decor & setup", "Decorator"],
      ["17:30", "18:30", "Guest arrival & welcome drinks", "Host"],
      ["18:30", "19:30", "Games & entertainment", "Entertainer"],
      ["19:30", "20:00", "Cake cutting", "Family"],
      ["20:00", "21:30", "Dinner", "Caterer"],
      ["21:30", "22:00", "Return gifts & goodbyes", "Host"],
    ],
    arrival: 1,
  },
  corporate: {
    split: [
      ["Venue", 30, "Conference hall"],
      ["Catering", 30, "Breakfast, lunch, tea breaks"],
      ["AV & Tech", 15, "Stage, sound, screens, streaming"],
      ["Speakers & Hosts", 8, "Fees and travel"],
      ["Branding & Print", 7, "Standees, badges, kits"],
      ["Logistics", 5, "Registration desk, staff"],
      ["Contingency", 5, "Buffer"],
    ],
    day: [
      ["07:30", "09:00", "AV check & registration desk setup", "AV vendor"],
      ["09:00", "09:45", "Registration & breakfast", "Logistics"],
      ["09:45", "11:15", "Opening keynote", "Host"],
      ["11:15", "11:30", "Tea break", "Caterer"],
      ["11:30", "13:00", "Panel sessions", "Moderator"],
      ["13:00", "14:00", "Lunch & networking", "Caterer"],
      ["14:00", "16:30", "Breakout workshops", "Speakers"],
      ["16:30", "17:30", "Closing & vote of thanks", "Host"],
    ],
    arrival: 1,
  },
  default: {
    split: [
      ["Venue", 25, "Venue rental"],
      ["Catering", 35, "Food & beverages"],
      ["Decor", 12, "Theme decor"],
      ["Entertainment", 10, "Music / performers"],
      ["Photography", 8, "Photographer"],
      ["Invitations", 3, "Invites"],
      ["Contingency", 7, "Buffer"],
    ],
    day: [
      ["10:00", "14:00", "Venue setup & decor", "Decorator"],
      ["16:00", "17:00", "Guest arrival & welcome", "Host"],
      ["17:00", "19:00", "Main programme", "Event lead"],
      ["19:00", "21:00", "Dinner", "Caterer"],
      ["21:00", "22:00", "Wrap-up & vendor checkout", "Event lead"],
    ],
    arrival: 1,
  },
};

function template(eventType: string): Template {
  const t = eventType.toLowerCase();
  if (/wedding|marriage|shaadi|engagement|reception/.test(t)) return TEMPLATES.wedding;
  if (/birthday|anniversary|baby|party/.test(t)) return TEMPLATES.birthday;
  if (/corporate|conference|launch|seminar|summit|offsite|meetup/.test(t)) return TEMPLATES.corporate;
  return TEMPLATES.default;
}

const MILESTONES: [number, string, string][] = [
  [-45, "Shortlist & book venue", "Event lead"],
  [-30, "Caterer tasting & menu lock", "Event lead"],
  [-21, "Send invitations", "Host"],
  [-14, "Decor & vendor design meeting", "Decorator"],
  [-7, "Final vendor confirmations & payments", "Event lead"],
  [-2, "Vendor briefing & run-of-show walkthrough", "Event lead"],
];

const BASE_CHECKLIST: [string, string, number, ChecklistItem["priority"]][] = [
  ["Book the venue and pay advance", "Venue", -45, "high"],
  ["Shortlist caterers and finalise menu", "Catering", -30, "high"],
  ["Send invitations and track RSVPs", "Guests", -21, "high"],
  ["Book photographer / videographer", "Vendors", -21, "medium"],
  ["Finalise decor theme with decorator", "Decor", -14, "medium"],
  ["Confirm final guest headcount with caterer", "Catering", -5, "high"],
  ["Pay vendor balances and collect invoices", "Finance", -3, "medium"],
  ["Prepare emergency kit (safety pins, chargers, meds)", "Logistics", -1, "low"],
];

const PRIORITY_RE: Record<string, RegExp> = {
  Food: /cater|food|cake/i,
  Decor: /decor|flower/i,
  Entertainment: /entertain|music/i,
  Photography: /photo/i,
  Venue: /venue/i,
  "Guest experience": /gift|invitation|logistics|attire/i,
};

const CATEGORY_WORDS: [RegExp, RegExp][] = [
  [/decor|flower/i, /decor|flower/i],
  [/food|cater|menu|meal/i, /cater/i],
  [/entertain|music|dj|band/i, /entertain|music/i],
  [/photo|video/i, /photo/i],
  [/venue|hall/i, /venue/i],
];

/** Move `amount` into `target` from the other lines (largest first), keeping the total fixed. Catering is never a donor. */
function shift(plan: Plan, target: BudgetItem, amount: number) {
  let left = amount;
  const donors = plan.budget.filter((b) => b !== target && !/cater/i.test(b.category)).sort((a, b) => b.amount - a.amount);
  for (const d of donors) {
    const take = Math.min(left, Math.floor(d.amount * 0.35));
    d.amount -= take;
    left -= take;
    if (left <= 0) break;
  }
  target.amount += amount - left;
  return amount - left;
}

const FOOD_NOTE = { veg: "Pure veg menu", "non-veg": "Veg + non-veg menu", mixed: "Veg + non-veg counters", jain: "Jain menu (no onion / garlic)" } as const;

function shiftDay(tpl: Template, startTime?: string): [string, string, string, string][] {
  if (!startTime) return tpl.day;
  const delta = toMinutes(startTime) - toMinutes(tpl.day[tpl.arrival][0]);
  const max = 23 * 60 + 59;
  return tpl.day
    .map(([s, e, t, o]) => [Math.max(5 * 60, toMinutes(s) + delta), Math.min(max, toMinutes(e) + delta), t, o] as const)
    .filter(([s, e]) => e > s)
    .map(([s, e, t, o]) => [fromMinutes(s), fromMinutes(e), t, o]);
}

/** Handle a free-text change request the way a simple rule-based planner can. */
function applyUserRequest(plan: Plan, input: EventInput, issue: Issue): string {
  const text = issue.message.replace(/^Still open: /, "");
  const more = /(more|increase|raise|boost|bigger|extra|add)\b/i.test(text);
  const less = /(less|reduce|cut|lower|trim|smaller|decrease)\b/i.test(text);
  for (const [word, cat] of CATEGORY_WORDS) {
    if (!word.test(text)) continue;
    const line = plan.budget.find((b) => cat.test(b.category));
    if (!line) break;
    if (more) {
      const moved = shift(plan, line, Math.round(input.budget * 0.08));
      return `Moved ${inr(moved)} into ${line.category} (now ${inr(line.amount)}) from other lines; total unchanged.`;
    }
    if (less) {
      const cont = plan.budget.find((b) => /contingency/i.test(b.category) && b !== line) ?? plan.budget.find((b) => b !== line)!;
      const cut = Math.round(line.amount * 0.25);
      line.amount -= cut;
      cont.amount += cut;
      return `Cut ${line.category} by ${inr(cut)} and moved it to ${cont.category}; total unchanged.`;
    }
  }
  if (/eco|sustainab|green|plastic/i.test(text)) {
    const due = clampDate(addDays(input.eventDate, -10), input.today, input.eventDate);
    plan.checklist.push(
      { task: "Order reusable / biodegradable tableware (no single-use plastic)", category: "Sustainability", priority: "medium", due },
      { task: "Arrange segregated waste bins and a recycling pickup", category: "Sustainability", priority: "medium", due },
      { task: "Send digital invitations instead of printed cards", category: "Sustainability", priority: "low", due: clampDate(addDays(input.eventDate, -21), input.today, input.eventDate) },
    );
    return "Added 3 sustainability tasks: reusable tableware, waste segregation, digital invites.";
  }
  const extra = text.match(/photo ?booth|dj|games|band|live music/i);
  if (extra) {
    plan.checklist.push({ task: `Book ${extra[0]} vendor`, category: "Entertainment", priority: "medium", due: clampDate(addDays(input.eventDate, -14), input.today, input.eventDate) });
    return `Added a task to book the ${extra[0]}.`;
  }
  return "DEMO: free-text requests need live AI (set GEMINI_API_KEY). Demo mode understands budget shifts (e.g. “more budget for decor”), eco-friendly, and adding a DJ / photo booth.";
}

/** Offline rule-based stand-ins for the three agents, used when GEMINI_API_KEY is not set. */
export function demoAgents(delayMs = Number(process.env.DEMO_DELAY_MS ?? 900)): Agents {
  const wait = (ms: number) => (delayMs > 0 ? new Promise((r) => setTimeout(r, ms * (delayMs / 900))) : Promise.resolve());
  return {
    async mastermind(input) {
      await wait(900);
      const days = diffDays(input.today, input.eventDate);
      const where = input.city ? ` in ${input.city}` : "";
      return {
        summary: `Plan a ${input.eventType}${where} for ${input.guests} guests on ${input.eventDate} (${days} days away) within ${inr(input.budget)}. Work is split into schedule, budget and checklist tasks for Workhorse, and Devil's Advocate reviews it before sign-off.`,
        assumptions: [
          `Single-day ${input.venueSetting && input.venueSetting !== "either" ? input.venueSetting + " " : ""}event at one venue${where}`,
          `Roughly ${inr(input.budget / Math.max(1, input.guests))} available per guest`,
          input.foodPref ? FOOD_NOTE[input.foodPref] : "Menu preference not specified",
          ...(input.priorities?.length ? [`Priorities get a larger budget share: ${input.priorities.join(", ")}`] : []),
          ...(input.notes ? [`Client notes recorded: “${input.notes.slice(0, 120)}”`] : []),
        ],
        tasks: [
          { id: "T1", part: "schedule", title: "Pre-event milestones", instructions: "Lay out booking and confirmation milestones from today to the event." },
          { id: "T2", part: "schedule", title: "Event-day run of show", instructions: `Time blocks for setup, main programme, food and wrap-up${input.startTime ? `, guests arriving at ${input.startTime}` : ""}.` },
          { id: "T3", part: "budget", title: "Budget split by category", instructions: `Split ${inr(input.budget)} using standard ${input.eventType} percentages; catering scaled to ${input.guests} guests.` },
          { id: "T4", part: "checklist", title: "Vendor & logistics checklist", instructions: "Tasks with due dates for every vendor and logistics need." },
          { id: "T5", part: "checklist", title: "Guest-count readiness", instructions: `Make sure seating, food and safety cover all ${input.guests} guests.` },
        ],
      };
    },

    async workhorse(input, _brief, prev, issues) {
      await wait(1100);
      const tpl = template(input.eventType);

      if (prev && issues?.length) {
        // Revision: apply the deterministic repairs for code-found issues and handle the critic's / user's notes.
        const { plan, fixes } = repairPlan(prev, input);
        const out: { issueId: string; fix: string }[] = [];
        for (const issue of issues) {
          if (issue.source === "code") {
            const key = issue.id.split("#")[0];
            out.push({ issueId: issue.id, fix: fixes[key] ?? "Corrected the flagged values." });
          } else if (issue.source === "user") {
            out.push({ issueId: issue.id, fix: applyUserRequest(plan, input, issue) });
          } else if (/catering/i.test(issue.message)) {
            const cat = plan.budget.find((b) => /cater/i.test(b.category))!;
            shift(plan, cat, Math.max(0, Math.round(input.guests * 450) - cat.amount));
            out.push({ issueId: issue.id, fix: `Raised Catering to ${inr(cat.amount)} (${inr(cat.amount / input.guests)}/guest) by trimming other lines; total unchanged.` });
          } else if (/invitation/i.test(issue.message)) {
            const due = clampDate(addDays(input.eventDate, -7), input.today, input.eventDate);
            plan.checklist.forEach((c) => {
              if (/invit|rsvp/i.test(c.task)) c.due = due;
            });
            out.push({ issueId: issue.id, fix: `Moved invitations due date to ${due}.` });
          }
        }
        plan.checklist.sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
        return { plan, fixes: out };
      }

      // First draft: naive and fixed-offset on purpose.
      const budget: BudgetItem[] = tpl.split.map(([category, pct, notes]) => {
        const boosted = input.priorities?.some((p) => PRIORITY_RE[p]?.test(category)) ? pct + 4 : pct;
        const note = /cater/i.test(category) && input.foodPref ? `${notes}, ${FOOD_NOTE[input.foodPref].toLowerCase()}` : notes;
        return {
          category,
          amount: Math.round((input.budget * boosted) / 100 / 5000) * 5000, // planners round to ₹5,000
          notes: `${/venue/i.test(category) && input.city ? `${note} in ${input.city}` : note} (${boosted}%)`,
        };
      });
      const schedule: ScheduleBlock[] = [
        ...MILESTONES.map(([off, title, owner]) => ({ date: addDays(input.eventDate, off), start: "11:00", end: "13:00", title, owner, notes: `T${off} days` })),
        ...shiftDay(tpl, input.startTime).map(([start, end, title, owner]) => ({ date: input.eventDate, start, end, title, owner, notes: "Event day" })),
      ];
      const checklist: ChecklistItem[] = BASE_CHECKLIST.map(([task, category, off, priority]) => ({
        task,
        category,
        due: addDays(input.eventDate, off),
        priority,
      }));
      return { plan: { schedule, budget, checklist }, fixes: [] };
    },

    async devilsAdvocate(input, plan: Plan, _code: Finding[], prior): Promise<DevilsAdvocateReview> {
      await wait(1000);
      const issues: DevilsAdvocateReview["issues"] = [];
      const cat = plan.budget.find((b) => /cater/i.test(b.category));
      const perHead = cat ? cat.amount / Math.max(1, input.guests) : 0;
      const affordable = input.budget / Math.max(1, input.guests) >= 900;
      if (cat && affordable && perHead < 400 && !prior.some((p) => /catering/i.test(p.message)))
        issues.push({
          area: "budget",
          severity: "warning",
          message: `Catering is only ${inr(perHead)} per guest, too low for a plated/buffet meal for ${input.guests} guests.`,
          suggestion: "Raise catering to ~₹450/guest by trimming decor and entertainment.",
        });
      const req = GUEST_REQUIREMENTS.find((r) => r.key === "invites");
      const inv = plan.checklist.find((c) => req?.pattern.test(c.task));
      if (inv && diffDays(input.today, input.eventDate) >= 7 && diffDays(inv.due, input.eventDate) < 3 && !prior.some((p) => /invitation/i.test(p.message)))
        issues.push({
          area: "checklist",
          severity: "error",
          message: `Invitations are due only ${diffDays(inv.due, input.eventDate)} day(s) before the event, which doesn't give guests time to plan.`,
          suggestion: `Send invitations by ${clampDate(addDays(input.eventDate, -7), input.today, input.eventDate)} at the latest.`,
        });
      // Verify earlier notes: catering still too low, or a user request the demo planner could not apply.
      const unresolvedIds = prior
        .filter((p) => {
          if (/catering is only/i.test(p.message)) {
            const c = plan.budget.find((b) => /cater/i.test(b.category));
            return !c || c.amount / input.guests < 400;
          }
          if (p.source === "user") return !p.fix || p.fix.startsWith("DEMO:");
          return false;
        })
        .map((p) => p.id);
      return { issues, unresolvedIds };
    },
  };
}
