import type { AgentId } from "@/lib/types";

export const AGENTS: Record<AgentId, { name: string; role: string; initials: string; dot: string; chip: string; ring: string }> = {
  mastermind: { name: "Mastermind", role: "Plans & assigns", initials: "M", dot: "bg-violet-600", chip: "bg-violet-50 text-violet-700 ring-violet-200", ring: "ring-violet-200" },
  workhorse: { name: "Workhorse", role: "Builds the plan", initials: "W", dot: "bg-amber-500", chip: "bg-amber-50 text-amber-800 ring-amber-200", ring: "ring-amber-200" },
  devil: { name: "Devil's Advocate", role: "Hunts for mistakes", initials: "D", dot: "bg-rose-600", chip: "bg-rose-50 text-rose-700 ring-rose-200", ring: "ring-rose-200" },
  code: { name: "Code Checks", role: "Deterministic validator", initials: "</>", dot: "bg-slate-700", chip: "bg-slate-100 text-slate-700 ring-slate-300", ring: "ring-slate-300" },
};

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-slate-200 bg-white shadow-sm ${className}`}>{children}</section>;
}

export function CardHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
      <div>
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

export const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");

export function Spinner({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity=".25" strokeWidth="3" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function CheckIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 20 20" fill="currentColor" aria-hidden>
      <path fillRule="evenodd" d="M16.7 5.3a1 1 0 0 1 0 1.4l-8 8a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.4L8 12.6l7.3-7.3a1 1 0 0 1 1.4 0Z" clipRule="evenodd" />
    </svg>
  );
}

export function AlertIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 20 20" fill="currentColor" aria-hidden>
      <path fillRule="evenodd" d="M8.3 2.9a2 2 0 0 1 3.4 0l6.1 10.6A2 2 0 0 1 16.1 16.5H3.9a2 2 0 0 1-1.7-3L8.3 2.9ZM10 7a1 1 0 0 0-1 1v3a1 1 0 1 0 2 0V8a1 1 0 0 0-1-1Zm0 8a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" clipRule="evenodd" />
    </svg>
  );
}
