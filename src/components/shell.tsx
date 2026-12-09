"use client";

import { CalendarDays, Plus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { useEvents, useHydrated } from "@/lib/store";
import { ThemeToggle } from "./theme";
import { cx, GithubIcon } from "./ui";

const REPO_URL = "https://github.com/dhruvbarots119-svg/eventpilot-ai";

function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-2 font-semibold tracking-tight text-fg", className)}>
      <span className="flex h-7 w-7 items-center justify-center rounded-[7px] bg-fg text-canvas">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M3 11l18-8-8 18-2-8-8-2z" />
        </svg>
      </span>
      <span>
        EventPilot <span className="font-normal text-muted">AI</span>
      </span>
    </span>
  );
}

export function Header() {
  return (
    <header className="frosted sticky top-0 z-40 border-b border-line print:hidden">
      <div className="mx-auto flex h-14 max-w-[1080px] items-center gap-2 px-4 sm:px-6">
        <Link href="/" className="focus-ring mr-2 rounded-lg" aria-label="EventPilot AI home">
          <Logo />
        </Link>
        {/* The active-link state depends on the URL, so it streams in; the static shell renders the same links. */}
        <Suspense fallback={<Nav path={null} />}>
          <ActiveNav />
        </Suspense>
        <div className="ml-auto flex items-center gap-1">
          <a href={REPO_URL} target="_blank" rel="noreferrer" aria-label="Source on GitHub" className="focus-ring inline-flex h-11 w-11 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg">
            <GithubIcon />
          </a>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

/** Fired when "New plan" is clicked while already on the home page. */
export const NEW_PLAN_EVENT = "eventpilot:new-plan";

function ActiveNav() {
  return <Nav path={usePathname()} />;
}

function Nav({ path }: { path: string | null }) {
  const events = useEvents();
  const hydrated = useHydrated();
  const nav = [
    { href: "/", label: "New plan", icon: <Plus className="h-4 w-4" />, active: path === "/" },
    { href: "/events", label: "My events", icon: <CalendarDays className="h-4 w-4" />, active: !!path?.startsWith("/event"), count: hydrated ? events.length : undefined },
  ];
  return (
    <nav className="flex items-center gap-0.5" aria-label="Main">
      {nav.map((n) => (
        <Link
          key={n.href}
          href={n.href}
          onClick={() => {
            if (n.href === "/" && path === "/") window.dispatchEvent(new Event(NEW_PLAN_EVENT));
          }}
          aria-current={n.active ? "page" : undefined}
          className={cx("focus-ring inline-flex h-11 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium transition-colors", n.active ? "text-fg" : "text-muted hover:text-fg")}
        >
          {n.icon}
          <span className="hidden sm:inline">{n.label}</span>
          {!!n.count && <span className="rounded-full bg-brand-soft px-1.5 text-[11px] text-brand-ink tabular-nums">{n.count}</span>}
        </Link>
      ))}
    </nav>
  );
}

export function Footer() {
  return (
    <footer className="no-print border-t border-line">
      <div className="mx-auto flex max-w-[1080px] flex-col items-start justify-between gap-2 px-4 py-8 text-xs text-subtle sm:flex-row sm:px-6">
        <span>EventPilot AI · Mastermind → Workhorse → Devil’s Advocate</span>
        <span>Your events are stored only in this browser.</span>
      </div>
    </footer>
  );
}
