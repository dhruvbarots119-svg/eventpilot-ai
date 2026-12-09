/**
 * The three-agent team from the brief:
 * - Mastermind: breaks the event into tasks (src/lib/agents/mastermind.ts)
 * - Workhorse: drafts and revises the plan (src/lib/agents/workhorse.ts)
 * - Devil's Advocate: reviews each draft, max 2 revision rounds (src/lib/agents/devilsAdvocate.ts)
 * The loop itself lives in src/lib/pipeline.ts.
 */
import type { Finding } from "../checks";
import type { Brief, EventInput, Fix, Issue, Plan } from "../types";
import { devilsAdvocate, type DevilsAdvocateReview } from "./devilsAdvocate";
import { mastermind } from "./mastermind";
import { workhorse } from "./workhorse";

export type { DevilsAdvocateReview };

/** The agent contract the pipeline runs against (Gemini-backed or offline demo). */
export interface Agents {
  mastermind(input: EventInput): Promise<Brief>;
  workhorse(input: EventInput, brief: Brief, prev?: Plan, issues?: Issue[]): Promise<{ plan: Plan; fixes: Fix[] }>;
  devilsAdvocate(input: EventInput, plan: Plan, codeFindings: Finding[], prior: Issue[]): Promise<DevilsAdvocateReview>;
}

/** Returns the Gemini-backed agent team, all sharing one abort signal. */
export function geminiAgents(signal?: AbortSignal): Agents {
  return {
    mastermind: (input) => mastermind(input, signal),
    workhorse: (input, brief, prev, issues) => workhorse(input, brief, prev, issues, signal),
    devilsAdvocate: (input, plan, findings, prior) => devilsAdvocate(input, plan, findings, prior, signal),
  };
}
