"use client";

import {
  ArrowRight,
  Brain,
  Building2,
  CalendarDays,
  ChevronDown,
  Clock,
  Flame,
  Hammer,
  IndianRupee,
  Leaf,
  MapPin,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { addDays, diffDays, formatDate } from "@/lib/dates";
import { createEvent, StorageFullError, useEvents, useHydrated } from "@/lib/store";
import { FOOD_PREFS, PRIORITIES, type EventInput, type FoodPref, type Priority, type VenueSetting } from "@/lib/types";
import { useAgentRun } from "@/lib/use-run";
import { useToast } from "./overlays";
import { Timeline } from "./Timeline";
import { Badge, Button, Card, CardHeader, Chip, compactInr, cx, Field, inr, Input, Progress, Segmented, Select, Textarea } from "./ui";

const EVENT_TYPES = ["Wedding", "Engagement", "Reception", "Birthday Party", "Anniversary", "Corporate Conference", "Product Launch", "Team Offsite", "Diwali Party", "Baby Shower", "College Fest", "Reunion"];

const FOOD_LABEL: Record<FoodPref, string> = { veg: "Veg", "non-veg": "Non-veg", mixed: "Mixed", jain: "Jain" };

type Form = {
  typeChoice: string;
  customType: string;
  eventDate: string;
  budget: string;
  guests: string;
  city: string;
  startTime: string;
  venueSetting: VenueSetting;
  foodPref: FoodPref | "";
  priorities: Priority[];
  notes: string;
};

const PRESETS: { label: string; days: number; f: Partial<Form> }[] = [
  { label: "Wedding in Jaipur", days: 60, f: { typeChoice: "Wedding", budget: "1500000", guests: "250", city: "Jaipur", startTime: "18:00", venueSetting: "outdoor", foodPref: "veg", priorities: ["Decor", "Food"], notes: "Royal Rajasthani theme, sangeet the night before" } },
  { label: "Corporate offsite", days: 30, f: { typeChoice: "Team Offsite", budget: "600000", guests: "80", city: "Bengaluru", startTime: "09:30", venueSetting: "indoor", foodPref: "mixed", priorities: ["Guest experience"], notes: "" } },
  { label: "Kid’s birthday", days: 14, f: { typeChoice: "Birthday Party", budget: "60000", guests: "40", city: "Pune", startTime: "17:00", venueSetting: "indoor", foodPref: "veg", priorities: ["Entertainment"], notes: "6th birthday, superhero theme" } },
];

const localToday = () => new Date().toLocaleDateString("en-CA");
const noSubscribe = () => () => {};

export default function NewPlan() {
  const router = useRouter();
  const toast = useToast();
  const today = useSyncExternalStore(noSubscribe, localToday, () => "");
  const hydrated = useHydrated();
  const events = useEvents();
  const run = useAgentRun();
  const [mode, setMode] = useState<{ mode: "gemini" | "demo"; model?: string } | null>(null);
  const [showMore, setShowMore] = useState(true);
  const [submitted, setSubmitted] = useState<EventInput | null>(null);
  const [f, setF] = useState<Form>({ typeChoice: "Wedding", customType: "", eventDate: "", budget: "500000", guests: "150", city: "", startTime: "", venueSetting: "either", foodPref: "", priorities: [], notes: "" });
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    fetch("/api/plan")
      .then((r) => r.json())
      .then(setMode)
      .catch(() => {});
  }, []);

  const eventDate = f.eventDate || (today ? addDays(today, 45) : "");
  const eventType = f.typeChoice === "Other" ? f.customType.trim() : f.typeChoice;
  const budget = Number(f.budget);
  const guests = Number(f.guests);
  const errors: Partial<Record<"type" | "date" | "budget" | "guests", string>> = {};
  if (!eventType) errors.type = "Enter an event type.";
  if (today && eventDate && eventDate < today) errors.date = "The event date can’t be in the past.";
  if (today && eventDate > addDays(today, 730)) errors.date = "Pick a date within 2 years.";
  if (!(budget >= 1000)) errors.budget = "Budget must be at least ₹1,000.";
  if (!(guests >= 1)) errors.guests = "Add at least 1 guest.";
  else if (guests > 100000) errors.guests = "That’s more than 1,00,000 guests.";
  const valid = Object.keys(errors).length === 0 && !!eventDate;

  function applyPreset(p: (typeof PRESETS)[number]) {
    setF((prev) => ({ ...prev, customType: "", priorities: [], notes: "", ...p.f, eventDate: today ? addDays(today, p.days) : "" }));
    setShowMore(true);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || run.running) return;
    const input: EventInput = {
      eventType,
      eventDate,
      budget: Math.round(budget),
      guests: Math.round(guests),
      today: localToday(),
      city: f.city.trim() || undefined,
      startTime: f.startTime || undefined,
      venueSetting: f.venueSetting,
      foodPref: f.foodPref || undefined,
      priorities: f.priorities.length ? f.priorities : undefined,
      notes: f.notes.trim() || undefined,
    };
    setSubmitted(input);
    window.scrollTo({ top: 0, behavior: "smooth" });
    const out = await run.start("/api/plan", input);
    if (!out) return;
    try {
      const saved = createEvent(input, out.result, out.steps);
      toast({ tone: "success", title: "Plan ready and saved", body: `${out.result.meta.issuesCaught} issues caught · ${out.result.meta.issuesFixed} fixed` });
      router.push(`/event/${saved.id}`);
    } catch (err) {
      toast({ tone: "error", title: "Couldn’t save the plan", body: err instanceof StorageFullError ? err.message : String(err) });
    }
  }

  // ---------- Running view ----------
  if (submitted && (run.running || run.error || run.result)) {
    const doneSteps = run.steps.filter((s) => s.status !== "running").length;
    const caught = run.steps.flatMap((s) => s.issues ?? []).filter((i) => i.source !== "user").length;
    return (
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Badge tone="brand" icon={<Sparkles className="h-3 w-3" />}>
              {run.running ? "Agents at work" : run.error ? "Run stopped" : "Plan ready"}
            </Badge>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-fg sm:text-3xl">{submitted.eventType}{submitted.city ? ` in ${submitted.city}` : ""}</h1>
            <p className="mt-1 text-sm text-muted">
              {formatDate(submitted.eventDate)} · {submitted.guests.toLocaleString("en-IN")} guests · {inr(submitted.budget)}
            </p>
          </div>
          {run.running ? (
            <Button
              variant="secondary"
              icon={<X className="h-4 w-4" />}
              onClick={() => {
                run.cancel();
                setSubmitted(null);
              }}
            >
              Cancel
            </Button>
          ) : (
            <Button variant="secondary" onClick={() => { run.reset(); setSubmitted(null); }}>
              Edit details
            </Button>
          )}
        </div>
        <Card className="mt-6">
          <div className="border-b border-line px-5 py-4">
            <div className="flex items-center justify-between text-[13px]">
              <span className="font-medium text-fg">Live agent timeline</span>
              <span className="text-muted tabular-nums">
                {doneSteps} steps · {caught} issue{caught === 1 ? "" : "s"} caught
              </span>
            </div>
            <div className="mt-2.5">
              <Progress value={run.result ? 100 : Math.min(92, doneSteps * 13 + 4)} label="Planning progress" />
            </div>
          </div>
          <div className="p-5">
            <Timeline steps={run.steps} running={run.running} />
            {run.error && (
              <div className="mt-5 rounded-xl p-4 text-sm tone-red ring-1 ring-inset">
                <p className="font-medium">{run.error}</p>
                <Button className="mt-3" size="sm" variant="secondary" onClick={(e) => submit(e as unknown as React.FormEvent)}>
                  Try again
                </Button>
              </div>
            )}
          </div>
        </Card>
      </div>
    );
  }

  // ---------- Form view ----------
  const recent = hydrated ? events.slice(0, 3) : [];
  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
      <section className="grid gap-10 pt-10 pb-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:pt-16">
        <div>
          {mode && (
            <Badge tone={mode.mode === "gemini" ? "green" : "amber"} icon={<span className={cx("h-1.5 w-1.5 rounded-full", mode.mode === "gemini" ? "bg-emerald-500" : "bg-amber-500")} />}>
              {mode.mode === "gemini" ? `Live · ${mode.model ?? "Gemini"}` : "Demo mode · add GEMINI_API_KEY for live AI"}
            </Badge>
          )}
          <h1 className="mt-4 max-w-2xl text-4xl font-semibold tracking-tight text-balance text-fg sm:text-5xl">
            Plan any event with three AI agents that <span className="bg-gradient-to-r from-indigo-500 to-violet-500 bg-clip-text text-transparent">check each other’s work</span>.
          </h1>
          <p className="mt-4 max-w-xl text-base text-pretty text-muted sm:text-lg">
            A schedule, a ₹ budget that adds up to the rupee, and a checklist sized to your guest count, reviewed for mistakes before you see it.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <span className="text-[13px] text-subtle">Try:</span>
            {PRESETS.map((p) => (
              <Chip key={p.label} selected={false} onClick={() => applyPreset(p)} icon={<Sparkles className="h-3.5 w-3.5" />}>
                {p.label}
              </Chip>
            ))}
          </div>
        </div>
        <HowItWorks />
      </section>

      <Card>
        <form onSubmit={submit} noValidate>
          <CardHeader title="Event details" subtitle="The four essentials. Everything else is optional." icon={<CalendarDays className="h-4 w-4" />} />
          <div className="grid gap-x-5 gap-y-1 p-5 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Event type" htmlFor="type" error={errors.type}>
              <Select id="type" value={f.typeChoice} onChange={(e) => set("typeChoice", e.target.value)}>
                {EVENT_TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
                <option value="Other">Other…</option>
              </Select>
              {f.typeChoice === "Other" && <Input aria-label="Custom event type" className="mt-2" value={f.customType} onChange={(e) => set("customType", e.target.value)} placeholder="e.g. Housewarming" maxLength={60} />}
            </Field>
            <Field label="Event date" htmlFor="date" error={errors.date} hint={eventDate && today && eventDate >= today ? `${diffDays(today, eventDate)} days from today` : undefined}>
              <Input id="date" type="date" value={eventDate} min={today} max={today ? addDays(today, 730) : undefined} onChange={(e) => set("eventDate", e.target.value)} />
            </Field>
            <Field label="Total budget" htmlFor="budget" error={errors.budget} hint={budget ? `${inr(budget)}${budget >= 1e5 ? ` · ${compactInr(budget).replace("₹", "")}` : ""}` : undefined}>
              <div className="relative">
                <IndianRupee className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-subtle" />
                <Input id="budget" inputMode="numeric" autoComplete="off" value={f.budget} onChange={(e) => set("budget", e.target.value.replace(/[^\d]/g, ""))} className="pl-8 tabular-nums" />
              </div>
            </Field>
            <Field label="Guests" htmlFor="guests" error={errors.guests} hint={budget && guests ? `≈ ${inr(budget / guests)} per guest` : undefined}>
              <div className="relative">
                <Users className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-subtle" />
                <Input id="guests" inputMode="numeric" autoComplete="off" value={f.guests} onChange={(e) => set("guests", e.target.value.replace(/[^\d]/g, ""))} className="pl-8 tabular-nums" />
              </div>
            </Field>
          </div>

          <div className="border-t border-line">
            <button type="button" aria-expanded={showMore} onClick={() => setShowMore((s) => !s)} className="focus-ring flex w-full items-center justify-between px-5 py-3.5 text-left">
              <span className="text-sm font-medium text-fg">
                Preferences <span className="font-normal text-subtle">· city, timing, venue, food, priorities</span>
              </span>
              <ChevronDown className={cx("h-4 w-4 text-subtle transition-transform", showMore && "rotate-180")} />
            </button>
            {showMore && (
              <div className="animate-fade-in grid gap-x-5 gap-y-1 px-5 pb-2 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="City" htmlFor="city" optional>
                  <div className="relative">
                    <MapPin className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-subtle" />
                    <Input id="city" value={f.city} onChange={(e) => set("city", e.target.value)} placeholder="e.g. Mumbai" maxLength={60} className="pl-8" list="cities" />
                    <datalist id="cities">
                      {["Mumbai", "Delhi", "Bengaluru", "Hyderabad", "Chennai", "Kolkata", "Pune", "Ahmedabad", "Jaipur", "Goa", "Udaipur", "Lucknow", "Kochi", "Chandigarh"].map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                  </div>
                </Field>
                <Field label="Guests arrive at" htmlFor="start" optional hint="Anchors the event-day run of show">
                  <div className="relative">
                    <Clock className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-subtle" />
                    <Input id="start" type="time" value={f.startTime} onChange={(e) => set("startTime", e.target.value)} className="pl-8" />
                  </div>
                </Field>
                <Field label="Venue" optional>
                  <Segmented<VenueSetting>
                    label="Venue setting"
                    value={f.venueSetting}
                    onChange={(v) => set("venueSetting", v)}
                    options={[
                      { value: "either", label: "Any" },
                      { value: "indoor", label: "Indoor", icon: <Building2 className="h-3.5 w-3.5" /> },
                      { value: "outdoor", label: "Outdoor", icon: <Sun className="h-3.5 w-3.5" /> },
                    ]}
                  />
                </Field>
                <Field label="Food" optional>
                  <Segmented<FoodPref | "">
                    label="Food preference"
                    value={f.foodPref}
                    onChange={(v) => set("foodPref", v)}
                    options={[{ value: "", label: "Any" }, ...FOOD_PREFS.map((p) => ({ value: p, label: FOOD_LABEL[p], icon: p === "veg" || p === "jain" ? <Leaf className="h-3.5 w-3.5" /> : undefined }))]}
                  />
                </Field>
                <Field label="Priorities" optional className="sm:col-span-2" hint="These get a bigger share of the budget">
                  <div className="flex flex-wrap gap-2">
                    {PRIORITIES.map((p) => (
                      <Chip key={p} selected={f.priorities.includes(p)} onClick={() => set("priorities", f.priorities.includes(p) ? f.priorities.filter((x) => x !== p) : [...f.priorities, p])}>
                        {p}
                      </Chip>
                    ))}
                  </div>
                </Field>
                <Field label="Notes for the planners" htmlFor="notes" optional className="sm:col-span-2" hint={`${f.notes.length}/500`}>
                  <Textarea id="notes" rows={2} maxLength={500} value={f.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Theme, must-haves, things to avoid…" />
                </Field>
              </div>
            )}
          </div>

          <div className="flex flex-col-reverse items-stretch gap-3 border-t border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[13px] text-subtle">{mode?.mode === "gemini" ? "Usually takes 30–90 seconds." : "Demo mode runs in about 8 seconds."} Plans are saved in this browser.</p>
            <Button type="submit" variant="primary" size="lg" disabled={!valid} icon={<Sparkles className="h-4 w-4" />}>
              Plan my event
            </Button>
          </div>
        </form>
      </Card>

      {recent.length > 0 && (
        <section className="mt-10">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-fg">Continue planning</h2>
            <Link href="/events" className="text-[13px] font-medium text-brand hover:underline">
              All events
            </Link>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {recent.map((e) => (
              <Link key={e.id} href={`/event/${e.id}`} className="focus-ring group rounded-xl border border-line bg-surface p-4 shadow-card transition hover:border-line-strong">
                <p className="truncate text-sm font-medium text-fg">{e.name}</p>
                <p className="mt-1 text-xs text-muted">
                  {formatDate(e.input.eventDate)} · {compactInr(e.input.budget)}
                </p>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-brand">
                  Open <ArrowRight className="h-3 w-3 transition group-hover:translate-x-0.5" />
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function HowItWorks() {
  const rows = [
    { icon: <Brain className="h-4 w-4" />, dot: "bg-violet-600", name: "Mastermind", text: "Breaks your event into schedule, budget and checklist tasks." },
    { icon: <Hammer className="h-4 w-4" />, dot: "bg-amber-500", name: "Workhorse", text: "Builds each part as strict JSON: time blocks, ₹ split, due dates." },
    { icon: <Flame className="h-4 w-4" />, dot: "bg-rose-600", name: "Devil’s Advocate", text: "Hunts for mistakes and sends them back. Up to 2 fix rounds." },
    { icon: <ShieldCheck className="h-4 w-4" />, dot: "bg-slate-700 dark:bg-slate-500", name: "Code checks", text: "Budget sum, dates, overlaps and guest-count items, every round." },
  ];
  return (
    <Card className="self-start p-5">
      <p className="text-xs font-semibold tracking-wide text-subtle uppercase">How it works</p>
      <ol className="mt-4 space-y-4">
        {rows.map((r, i) => (
          <li key={r.name} className="relative flex gap-3">
            {i < rows.length - 1 && <span className="absolute top-8 bottom-[-16px] left-[15px] w-px bg-line" aria-hidden />}
            <span className={cx("relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white", r.dot)}>{r.icon}</span>
            <div>
              <p className="text-sm font-medium text-fg">{r.name}</p>
              <p className="text-[13px] text-muted">{r.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}
