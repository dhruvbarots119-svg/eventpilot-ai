export const VENUE_SETTINGS = ["indoor", "outdoor", "either"] as const;
export const FOOD_PREFS = ["veg", "non-veg", "mixed", "jain"] as const;
export const PRIORITIES = ["Food", "Decor", "Entertainment", "Photography", "Venue", "Guest experience"] as const;

export type VenueSetting = (typeof VENUE_SETTINGS)[number];
export type FoodPref = (typeof FOOD_PREFS)[number];
export type Priority = (typeof PRIORITIES)[number];

export type EventInput = {
  eventType: string;
  eventDate: string; // YYYY-MM-DD
  budget: number; // whole rupees
  guests: number;
  today: string; // YYYY-MM-DD, the planner's local date
  city?: string;
  startTime?: string; // HH:MM, when guests arrive on the day
  venueSetting?: VenueSetting;
  foodPref?: FoodPref;
  priorities?: Priority[];
  notes?: string;
};

export type ScheduleBlock = {
  id?: string;
  date: string; // YYYY-MM-DD
  start: string; // HH:MM (24h)
  end: string; // HH:MM (24h)
  title: string;
  owner: string;
  notes: string;
};

export type BudgetItem = {
  id?: string;
  category: string;
  amount: number; // whole rupees
  notes: string;
};

export type ChecklistItem = {
  id?: string;
  task: string;
  due: string; // YYYY-MM-DD
  category: string;
  priority: "high" | "medium" | "low";
};

export type Plan = {
  schedule: ScheduleBlock[];
  budget: BudgetItem[];
  checklist: ChecklistItem[];
};

export type Fix = { issueId: string; fix: string };

export type MastermindTask = {
  id: string;
  part: "schedule" | "budget" | "checklist";
  title: string;
  instructions: string;
};

export type Brief = {
  summary: string;
  assumptions: string[];
  tasks: MastermindTask[];
};

export type Area = "schedule" | "budget" | "checklist";

export type IssueStatus = "open" | "fixed" | "unresolved" | "auto-fixed";

export type Issue = {
  id: string;
  round: number;
  source: "code" | "devil" | "user";
  area: Area;
  severity: "error" | "warning";
  message: string;
  suggestion?: string;
  status: IssueStatus;
  fix?: string;
};

export type AgentId = "mastermind" | "workhorse" | "devil" | "code";

export type Step = {
  id: string;
  agent: AgentId;
  title: string;
  status: "running" | "done" | "error";
  summary?: string;
  round?: number;
  tasks?: MastermindTask[];
  assumptions?: string[];
  issues?: Issue[];
  fixes?: Fix[];
  startedAt: number;
  endedAt?: number;
};

export type RunMeta = {
  mode: "gemini" | "demo";
  model?: string;
  revisionRounds: number;
  issuesCaught: number;
  issuesFixed: number;
  approved: boolean;
  durationMs?: number;
};

export type RunResult = { plan: Plan; brief: Brief; issues: Issue[]; meta: RunMeta };

export type StreamEvent =
  | { type: "step"; step: Step }
  | ({ type: "result" } & RunResult)
  | { type: "error"; message: string };

/** A plan saved in the browser. */
export type SavedEvent = {
  id: string;
  version: 2;
  name: string;
  createdAt: number;
  updatedAt: number;
  input: EventInput;
  brief: Brief;
  plan: Plan;
  issues: Issue[];
  meta: RunMeta;
  steps: Step[];
  done: Record<string, boolean>; // checklist item id -> done
  refinements: { at: number; instruction: string; steps: Step[]; issues: Issue[] }[];
};
