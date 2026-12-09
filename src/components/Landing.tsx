"use client";

import { ArrowUpRight, Check } from "lucide-react";
import { cx } from "./ui";

/** Sky hero: headline, two CTAs and a fan of floating product cards. */
export function LandingHero({ onDemo, demoReady, mode }: { onDemo: () => void; demoReady: boolean; mode: { mode: "gemini" | "demo"; model?: string } | null }) {
  return (
    <section aria-labelledby="hero-h" className="sky relative isolate -mt-14 overflow-hidden pt-14">
      <Clouds />
      <div className="relative mx-auto max-w-[1080px] px-4 pt-20 pb-10 text-center sm:px-6 sm:pt-28">
        <h1 id="hero-h" className="t-display mx-auto max-w-[16ch] text-balance text-white drop-shadow-[0_1px_12px_rgb(0_60_140/0.25)]">
          Plan an event in under a minute.
        </h1>
        <p className="mx-auto mt-5 max-w-[46ch] text-[17px] leading-relaxed text-white/85 sm:text-[19px]">
          Three AI agents draft your schedule, ₹ budget and checklist, then check each other’s work before you see it.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <a href="#plan-form" onClick={(e) => { const f = document.getElementById("plan-form"); if (!f) return; e.preventDefault(); f.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); f.querySelector<HTMLElement>("input, select, textarea")?.focus({ preventScroll: true }); }} className="press focus-ring inline-flex min-h-12 items-center rounded-full bg-[#0b2a4a]/80 px-6 text-[15px] font-medium text-white ring-1 ring-white/20 backdrop-blur-md transition-colors hover:bg-[#0b2a4a]">
            Plan my event
          </a>
          <button
            type="button"
            onClick={onDemo}
            disabled={!demoReady}
            className="focus-ring group inline-flex min-h-12 items-center gap-3 rounded-full bg-[#d4f34a] py-1.5 pr-1.5 pl-6 text-[15px] font-semibold text-[#0b1f10] transition-transform hover:scale-[1.02] disabled:opacity-60"
          >
            Try a demo: wedding, 150 guests, ₹5,00,000
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0b1f10] text-[#d4f34a] transition-transform group-hover:rotate-45">
              <ArrowUpRight className="h-4 w-4" aria-hidden />
            </span>
          </button>
        </div>
        {mode && (
          <p className="mt-5 text-[13px] text-white/85">
            {mode.mode === "gemini" ? `Live on Google Gemini (${mode.model ?? "Flash"})` : "Demo mode. Add GEMINI_API_KEY for live AI."}
          </p>
        )}
      </div>
      <CardFan />
      <p className="relative px-4 pb-28 text-center text-[13px] font-medium text-[#0b2a4a]/70 dark:text-white/70">Budget adds up to the rupee · Every date checked · Max 2 review rounds</p>
    </section>
  );
}

function Clouds() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
      <div className="cloud left-[-10%] top-[55%] h-[260px] w-[520px]" />
      <div className="cloud right-[-8%] top-[48%] h-[300px] w-[560px] [animation-delay:-6s]" />
      <div className="cloud left-[30%] top-[78%] h-[220px] w-[700px] [animation-delay:-3s]" />
      <div className="cloud left-[8%] top-[12%] h-[120px] w-[300px] opacity-50 [animation-delay:-9s]" />
      <div className="cloud right-[10%] top-[20%] h-[110px] w-[260px] opacity-40 [animation-delay:-12s]" />
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-white/70 dark:to-black/40" />
    </div>
  );
}

const card = "fan-card shrink-0 rounded-2xl bg-white/95 p-3.5 text-left text-[#1d1d1f] shadow-[0_20px_50px_-12px_rgb(0_40_100/0.35)] ring-1 ring-white/60";

/** Decorative previews of real app screens, arranged in a shallow 3-D arc. */
function CardFan() {
  const cards: { w: string; tilt: number; el: React.ReactNode; hideSm?: boolean }[] = [
    {
      w: "w-36",
      tilt: 38,
      hideSm: true,
      el: (
        <>
          <p className="text-[10px] text-[#6e6e73]">Checklist</p>
          {["Book venue", "Lock caterer", "Send invites"].map((t, i) => (
            <p key={t} className="mt-1.5 flex items-center gap-1.5 text-[11px]">
              <span className={cx("flex h-3.5 w-3.5 items-center justify-center rounded-[4px]", i < 2 ? "bg-[#0071e3] text-white" : "ring-1 ring-[#c7c7cc]")}>{i < 2 && <Check className="h-2.5 w-2.5" strokeWidth={3} />}</span>
              {t}
            </p>
          ))}
        </>
      ),
    },
    {
      w: "w-40",
      tilt: 24,
      el: (
        <>
          <p className="text-[10px] text-[#6e6e73]">Budget</p>
          <p className="mt-1 text-[17px] font-semibold tracking-tight tabular-nums">₹5,00,000</p>
          <div className="mt-2 flex h-2 gap-px overflow-hidden rounded-full">
            {[36, 23, 15, 7, 7, 12].map((w, i) => (
              <span key={i} style={{ width: `${w}%`, background: ["#0071e3", "#4ba0f0", "#8ec2f5", "#2f5d8c", "#86868b", "#d2d2d7"][i] }} />
            ))}
          </div>
          <p className="mt-2 text-[10px] text-[#248a3d]">Adds up exactly</p>
        </>
      ),
    },
    {
      w: "w-44",
      tilt: 10,
      el: (
        <>
          <p className="text-[10px] text-[#6e6e73]">Event day · 7 Feb</p>
          {[
            ["16:00", "Guest welcome"],
            ["17:30", "Ceremony"],
            ["19:30", "Dinner"],
          ].map(([t, s]) => (
            <p key={t} className="mt-1.5 flex gap-2 text-[11px]">
              <span className="text-[#6e6e73] tabular-nums">{t}</span>
              {s}
            </p>
          ))}
        </>
      ),
    },
    {
      w: "w-48",
      tilt: 0,
      el: (
        <div className="-m-3.5 rounded-2xl bg-[#1d1d1f] p-3.5 text-white">
          <p className="flex items-center gap-1.5 text-[10px] text-white/60">
            <span className="h-1.5 w-1.5 rounded-full bg-[#ff9f0a]" /> Devil’s Advocate
          </p>
          <p className="mt-1.5 text-[13px] leading-snug font-medium">Caught a ₹20,000 overspend before you saw it.</p>
          <p className="mt-2 flex items-center gap-1.5 text-[11px] text-[#30d158]">
            <Check className="h-3 w-3" strokeWidth={3} /> Budget balanced
          </p>
        </div>
      ),
    },
    {
      w: "w-44",
      tilt: -10,
      el: (
        <div className="-m-3.5 rounded-2xl bg-[#0071e3] p-3.5 text-white">
          <p className="text-[10px] text-white/70">Mastermind</p>
          <p className="mt-1 text-[13px] leading-snug font-medium">Planned 6 tasks for Workhorse</p>
          <p className="mt-2 text-[10px] text-white/70">schedule · budget · checklist</p>
        </div>
      ),
    },
    {
      w: "w-40",
      tilt: -24,
      el: (
        <>
          <p className="text-[10px] text-[#6e6e73]">Per guest</p>
          <p className="mt-1 text-[22px] font-semibold tracking-tight tabular-nums">₹3,333</p>
          <p className="text-[10px] text-[#6e6e73]">150 guests</p>
        </>
      ),
    },
    {
      w: "w-36",
      tilt: -38,
      hideSm: true,
      el: (
        <div className="-m-3.5 rounded-2xl bg-[#d4f34a] p-3.5 text-[#0b1f10]">
          <p className="text-[10px] opacity-70">Countdown</p>
          <p className="mt-1 text-[22px] font-semibold tracking-tight tabular-nums">60 days</p>
          <p className="text-[10px] opacity-70">Add to Google Calendar</p>
        </div>
      ),
    },
  ];
  return (
    <div aria-hidden className="relative mx-auto flex max-w-[1180px] items-center justify-center gap-3 px-4 pt-4 pb-10 sm:gap-4">
      {cards.map((c, i) => (
        <div
          key={i}
          className={cx(card, c.w, i === 3 ? "" : "hidden sm:block")}
          style={{ transform: `perspective(1200px) rotateY(${c.tilt}deg) scale(${1 - Math.abs(c.tilt) / 260})`, animationDelay: `${120 + Math.abs(3 - i) * 70}ms` }}
        >
          {c.el}
        </div>
      ))}
    </div>
  );
}

/** Built-on row: the real services used (text marks, no third-party logos). */
export function TrustRow() {
  const items = ["Google Gemini", "Google Calendar", "Google Maps", "Google Fonts", "Next.js", "Vercel"];
  return (
    <section aria-label="Built with" className="border-b border-line">
      <ul className="mx-auto flex max-w-[1080px] flex-wrap items-center justify-center gap-x-10 gap-y-3 px-4 py-6 text-[14px] font-medium tracking-tight text-subtle sm:px-6">
        {items.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    </section>
  );
}

/** About section: headline + bento of proof points. */
export function AboutBento() {
  return (
    <section aria-labelledby="about-h" className="mx-auto max-w-[1080px] px-4 py-20 sm:px-6 sm:py-28">
      <p className="text-center text-[12px] font-medium tracking-[0.14em] text-subtle uppercase">How it works</p>
      <h2 id="about-h" className="t-title mx-auto mt-3 max-w-[22ch] text-center text-balance text-fg">
        Three agents that plan, build <span className="inline-block h-[0.8em] w-[0.8em] translate-y-[0.08em] rounded-full bg-brand align-baseline" aria-hidden /> and <span className="text-subtle">check each other.</span>
      </h2>
      <div className="mt-14 grid gap-4 md:grid-cols-3">
        <div className="sky relative flex min-h-64 flex-col justify-end overflow-hidden rounded-2xl p-5">
          <div className="cloud left-[-20%] top-[10%] h-32 w-72 opacity-80" aria-hidden />
          <div className="relative rounded-xl bg-white/95 p-4 text-[#1d1d1f]">
            <p className="text-[34px] leading-none font-semibold tracking-tight tabular-nums">3</p>
            <p className="mt-2 text-[13px] text-[#515154]">Mastermind breaks it down, Workhorse builds it, Devil’s Advocate finds the mistakes.</p>
          </div>
        </div>
        <div className="flex min-h-64 flex-col justify-between rounded-2xl bg-surface-2 p-5">
          <div>
            <p className="text-[12px] text-muted">Budget accuracy</p>
            <p className="mt-2 text-[34px] leading-none font-semibold tracking-tight text-fg tabular-nums">100%</p>
          </div>
          <p className="text-[14px] leading-relaxed text-muted">Code checks make every plan add up to the exact rupee, with no past dates and nothing missing for your guest count.</p>
        </div>
        <div className="grid min-h-64 gap-4">
          <div className="rounded-2xl bg-[#d4f34a] p-5 text-[#0b1f10]">
            <p className="text-[12px] opacity-70">Review rounds</p>
            <p className="mt-2 text-[34px] leading-none font-semibold tracking-tight tabular-nums">≤ 2</p>
            <p className="mt-2 text-[13px] opacity-80">Issues go back to Workhorse until they’re fixed.</p>
          </div>
          <div className="flex items-center justify-between rounded-2xl bg-[#1d1d1f] p-5 text-white dark:bg-surface-3">
            <p className="text-[13px] text-white/70">Exports</p>
            <p className="text-[14px] font-medium">PDF · Calendar · CSV</p>
          </div>
        </div>
      </div>
    </section>
  );
}
