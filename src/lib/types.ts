export type EventInput = {
  eventType: string;
  eventDate: string; // YYYY-MM-DD
  budget: number; // whole rupees
  guests: number;
  today: string; // YYYY-MM-DD, the planner's local date
};

export type ScheduleBlock = {
  date: string; // YYYY-MM-DD
  start: string; // HH:MM (24h)
  end: string; // HH:MM (24h)
  title: string;
  owner: string;
  notes: string;
};

export type BudgetItem = {
  category: string;
  amount: number; // whole rupees
  notes: string;
};

export type ChecklistItem = {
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
  source: "code" | "devil";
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
};

export type StreamEvent =
  | { type: "step"; step: Step }
  | { type: "result"; plan: Plan; brief: Brief; issues: Issue[]; meta: RunMeta }
  | { type: "error"; message: string };
