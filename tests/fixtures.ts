import type { EventInput, Plan, SavedEvent } from "@/lib/types";

export const input: EventInput = {
  eventType: "Wedding",
  eventDate: "2027-01-24",
  budget: 900000,
  guests: 220,
  today: "2026-12-09",
  city: "Jaipur",
  startTime: "18:00",
  venueSetting: "outdoor",
  foodPref: "veg",
  priorities: ["Decor"],
  notes: "Royal Rajasthani theme",
};

export const goodPlan = (): Plan => ({
  schedule: [
    { id: "s1", date: "2026-12-20", start: "11:00", end: "13:00", title: "Book venue", owner: "Host", notes: "" },
    { id: "s2", date: "2027-01-24", start: "14:00", end: "17:00", title: "Venue setup", owner: "Decorator", notes: "" },
    { id: "s3", date: "2027-01-24", start: "18:00", end: "22:00", title: "Ceremony and dinner", owner: "Family", notes: "" },
  ],
  budget: [
    { id: "b1", category: "Catering", amount: 400000, notes: "Veg buffet" },
    { id: "b2", category: "Venue", amount: 250000, notes: "" },
    { id: "b3", category: "Decor", amount: 200000, notes: "" },
    { id: "b4", category: "Contingency", amount: 50000, notes: "" },
  ],
  checklist: [
    { id: "c1", task: "Book the venue and pay advance", due: "2026-12-20", category: "Venue", priority: "high" },
    { id: "c2", task: "Finalise caterer and menu", due: "2027-01-05", category: "Food", priority: "high" },
    { id: "c3", task: "Send invitations and track RSVPs", due: "2026-12-30", category: "Guests", priority: "high" },
    { id: "c4", task: "Arrange seating, chairs and tables for all guests", due: "2027-01-15", category: "Logistics", priority: "medium" },
    { id: "c5", task: "Arrange parking and valet", due: "2027-01-15", category: "Logistics", priority: "medium" },
    { id: "c6", task: "Hire security and first-aid / safety cover", due: "2027-01-15", category: "Safety", priority: "medium" },
    { id: "c7", task: "Book a tent and a rain backup plan", due: "2027-01-10", category: "Venue", priority: "high" },
  ],
});

export const savedEvent = (plan: Plan = goodPlan()): SavedEvent => ({
  id: "evt123",
  version: 2,
  name: "Wedding · Jaipur",
  createdAt: 0,
  updatedAt: 0,
  input,
  brief: { summary: "A wedding", assumptions: [], tasks: [] },
  plan,
  issues: [],
  meta: { mode: "demo", revisionRounds: 1, issuesCaught: 0, issuesFixed: 0, approved: true },
  steps: [],
  done: { c1: true },
  refinements: [],
});
