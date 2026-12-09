import Link from "next/link";
import Planner from "@/components/Planner";

export default function Home() {
  return (
    <>
      <header className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2 font-semibold text-slate-900">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M3 11l18-8-8 18-2-8-8-2z" />
              </svg>
            </span>
            EventPilot <span className="text-indigo-600">AI</span>
          </Link>
          <a href="https://github.com/dhruvbarots119-svg/eventpilot-ai" className="text-sm text-slate-600 hover:text-slate-900" target="_blank" rel="noreferrer">
            GitHub
          </a>
        </div>
      </header>
      <main className="flex-1">
        <Planner />
      </main>
      <footer className="border-t border-slate-200 py-6 text-center text-xs text-slate-500">
        EventPilot AI · Mastermind → Workhorse → Devil’s Advocate · built with Next.js and Gemini
      </footer>
    </>
  );
}
