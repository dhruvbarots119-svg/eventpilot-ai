"use client";

import { ArrowRight, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { NEW_PLAN_EVENT } from "./shell";
import { useEffect, useState, useSyncExternalStore } from "react";
import { addDays, diffDays, formatDate } from "@/lib/dates";
import {
  createEvent,
  StorageFullError,
  useEvents,
  useHydrated,
} from "@/lib/store";
import {
  FOOD_PREFS,
  PRIORITIES,
  type EventInput,
  type FoodPref,
  type Priority,
  type VenueSetting,
} from "@/lib/types";
import { useAgentRun } from "@/lib/use-run";
import { useToast } from "./overlays";
import { AboutBento, LandingHero, TrustRow } from "./Landing";
import { Timeline } from "./Timeline";
import {
  Button,
  Card,
  Chip,
  compactInr,
  cx,
  Field,
  inr,
  Input,
  Progress,
  Segmented,
  Select,
  Textarea,
} from "./ui";

const EVENT_TYPES = [
  "Wedding",
  "Engagement",
  "Reception",
  "Birthday Party",
  "Anniversary",
  "Corporate Conference",
  "Product Launch",
  "Team Offsite",
  "Diwali Party",
  "Baby Shower",
  "College Fest",
  "Reunion",
];

const FOOD_LABEL: Record<FoodPref, string> = {
  veg: "Veg",
  "non-veg": "Non-veg",
  mixed: "Mixed",
  jain: "Jain",
};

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

/** One-click demo from the brief: a wedding for 150 guests on ₹5,00,000. */
const DEMO: Partial<Form> = {
  typeChoice: "Wedding",
  budget: "500000",
  guests: "150",
  city: "Jaipur",
  startTime: "18:00",
  venueSetting: "outdoor",
  foodPref: "veg",
  priorities: ["Decor", "Food"],
  notes: "Evening ceremony, simple and elegant.",
};

const PRESETS: { label: string; days: number; f: Partial<Form> }[] = [
  {
    label: "Wedding in Jaipur",
    days: 60,
    f: {
      typeChoice: "Wedding",
      budget: "1500000",
      guests: "250",
      city: "Jaipur",
      startTime: "18:00",
      venueSetting: "outdoor",
      foodPref: "veg",
      priorities: ["Decor", "Food"],
      notes: "Royal Rajasthani theme, sangeet the night before",
    },
  },
  {
    label: "Corporate offsite",
    days: 30,
    f: {
      typeChoice: "Team Offsite",
      budget: "600000",
      guests: "80",
      city: "Bengaluru",
      startTime: "09:30",
      venueSetting: "indoor",
      foodPref: "mixed",
      priorities: ["Guest experience"],
      notes: "",
    },
  },
  {
    label: "Kid’s birthday",
    days: 14,
    f: {
      typeChoice: "Birthday Party",
      budget: "60000",
      guests: "40",
      city: "Pune",
      startTime: "17:00",
      venueSetting: "indoor",
      foodPref: "veg",
      priorities: ["Entertainment"],
      notes: "6th birthday, superhero theme",
    },
  },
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
  const [mode, setMode] = useState<{
    mode: "gemini" | "demo";
    model?: string;
  } | null>(null);
  const [showMore, setShowMore] = useState(false);
  const [touched, setTouched] = useState(false);
  const [submitted, setSubmitted] = useState<EventInput | null>(null);
  const [f, setF] = useState<Form>({
    typeChoice: "Wedding",
    customType: "",
    eventDate: "",
    budget: "500000",
    guests: "150",
    city: "",
    startTime: "",
    venueSetting: "either",
    foodPref: "",
    priorities: [],
    notes: "",
  });
  const set = <K extends keyof Form>(k: K, v: Form[K]) =>
    setF((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    fetch("/api/plan")
      .then((r) => r.json())
      .then(setMode)
      .catch(() => {});
  }, []);

  const eventDate = f.eventDate || (today ? addDays(today, 45) : "");
  const eventType =
    f.typeChoice === "Other" ? f.customType.trim() : f.typeChoice;
  const budget = Number(f.budget);
  const guests = Number(f.guests);
  const errors: Partial<Record<"type" | "date" | "budget" | "guests", string>> =
    {};
  if (!eventType) errors.type = "Enter an event type.";
  if (today && eventDate && eventDate < today)
    errors.date = "The event date can’t be in the past.";
  if (today && eventDate > addDays(today, 730))
    errors.date = "Pick a date within 2 years.";
  if (!(budget >= 1000)) errors.budget = "Budget must be at least ₹1,000.";
  if (!(guests >= 1)) errors.guests = "Add at least 1 guest.";
  else if (guests > 100000) errors.guests = "That’s more than 1,00,000 guests.";
  const valid = Object.keys(errors).length === 0 && !!eventDate;

  function applyPreset(p: (typeof PRESETS)[number]) {
    setF((prev) => ({
      ...prev,
      customType: "",
      priorities: [],
      notes: "",
      ...p.f,
      eventDate: today ? addDays(today, p.days) : "",
    }));
    setShowMore(true);
  }

  const toInput = (x: Form, date: string): EventInput => ({
    eventType: x.typeChoice === "Other" ? x.customType.trim() : x.typeChoice,
    eventDate: date,
    budget: Math.round(Number(x.budget)),
    guests: Math.round(Number(x.guests)),
    today: localToday(),
    city: x.city.trim() || undefined,
    startTime: x.startTime || undefined,
    venueSetting: x.venueSetting,
    foodPref: x.foodPref || undefined,
    priorities: x.priorities.length ? x.priorities : undefined,
    notes: x.notes.trim() || undefined,
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!valid || run.running) return;
    void go(toInput(f, eventDate));
  }

  /** "Try a demo": fills the brief's sample event and runs it in one click. */
  function tryDemo() {
    const next = { ...f, customType: "", ...DEMO } as Form;
    const date = addDays(localToday(), 60);
    setF({ ...next, eventDate: date });
    void go(toInput(next, date));
  }

  /** Back to the landing page with a clean slate. */
  function startOver() {
    if (run.running) run.cancel();
    run.reset();
    setSubmitted(null);
    setTouched(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Next keeps this page alive in the router cache: when it is shown again
  // after a finished plan, come back to a clean landing page.
  useEffect(() => {
    if (run.result && !run.running) queueMicrotask(startOver);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onNew = () => startOver();
    window.addEventListener(NEW_PLAN_EVENT, onNew);
    return () => window.removeEventListener(NEW_PLAN_EVENT, onNew);
  });

  async function go(input: EventInput) {
    setSubmitted(input);
    window.scrollTo({ top: 0, behavior: "smooth" });
    const out = await run.start("/api/plan", input);
    if (!out) return;
    try {
      const saved = createEvent(input, out.result, out.steps);
      toast({
        tone: "success",
        title: "Plan ready and saved",
        body:
          out.result.meta.issuesCaught === 0
            ? "Devil’s Advocate ran 4 checks (budget sum, dates, guest scaling, essentials): all passed"
            : `${out.result.meta.issuesCaught} issues caught · ${out.result.meta.issuesFixed} fixed`,
      });
      router.push(`/event/${saved.id}`);
    } catch (err) {
      toast({
        tone: "error",
        title: "Couldn’t save the plan",
        body: err instanceof StorageFullError ? err.message : String(err),
      });
    }
  }

  // ---------- Running view ----------
  if (submitted && (run.running || run.error || run.result)) {
    const doneSteps = run.steps.filter((x) => x.status !== "running").length;
    const caught = run.steps
      .flatMap((x) => x.issues ?? [])
      .filter((i) => i.source !== "user").length;
    return (
      <div className="mx-auto max-w-[720px] px-4 py-10 sm:px-6 sm:py-16">
        <p className="text-[13px] text-muted" role="status">
          {run.running
            ? "The agents are working"
            : run.error
              ? "Stopped"
              : "Plan ready"}
        </p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-4">
          <h1 className="t-title text-fg">
            {submitted.eventType}
            {submitted.city ? ` in ${submitted.city}` : ""}
          </h1>
          {run.running ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                run.cancel();
                setSubmitted(null);
              }}
            >
              Cancel
            </Button>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                run.reset();
                setSubmitted(null);
              }}
            >
              Edit details
            </Button>
          )}
        </div>
        <p className="mt-2 text-[15px] text-muted tabular-nums">
          {formatDate(submitted.eventDate)} ·{" "}
          {submitted.guests.toLocaleString("en-IN")} guests ·{" "}
          {inr(submitted.budget)}
        </p>

        <div className="mt-8">
          <Progress
            value={run.result ? 100 : Math.min(92, doneSteps * 13 + 4)}
            label="Planning progress"
          />
          <p className="mt-2 text-[13px] text-subtle tabular-nums">
            {doneSteps} {doneSteps === 1 ? "step" : "steps"} done
            {caught > 0 &&
              ` · Devil’s Advocate found ${caught} ${caught === 1 ? "issue" : "issues"}`}
          </p>
        </div>

        <div className="mt-10">
          <Timeline steps={run.steps} running={run.running} />
          {run.error && (
            <div
              role="alert"
              className="mt-8 rounded-xl border border-line bg-surface p-5"
            >
              <p className="t-headline text-fg">That didn’t work.</p>
              <p className="mt-1 text-[15px] text-muted">{run.error}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button variant="primary" size="sm" onClick={() => void go(submitted)}>
                  Try again
                </Button>
                <Button variant="secondary" size="sm" onClick={startOver}>
                  Start over
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ---------- Form view ----------
  const recent = hydrated ? events.slice(0, 3) : [];
  const show = (k: keyof typeof errors) =>
    touched || k === "date" ? errors[k] : undefined;
  const stepGuests = (d: number) =>
    set(
      "guests",
      String(Math.max(1, Math.min(100000, (Number(f.guests) || 0) + d))),
    );
  return (
    <>
      <LandingHero onDemo={tryDemo} demoReady={!!today} mode={mode} />
      <div className="relative z-10 mx-auto -mt-20 max-w-[1080px] px-4 sm:px-6">
        <Card className="ring-2 ring-brand/25 shadow-[0_24px_60px_-20px_rgb(0_40_90/0.35)]">
          <form
            id="plan-form"
            onSubmit={submit}
            noValidate
            className="scroll-mt-20"
          >
            <div className="border-b border-line px-6 py-5">
              <p className="text-[12px] font-semibold uppercase tracking-wide text-brand">No sign-up needed</p>
              <h2 className="t-title mt-1 text-fg">Plan your event</h2>
              <p className="mt-0.5 text-[13px] text-muted">
                Four essentials. Everything else is optional.
              </p>
            </div>
            <div className="grid gap-x-6 gap-y-2 px-6 pt-6 pb-2 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Event type" htmlFor="type" error={show("type")}>
                <Select
                  id="type"
                  value={f.typeChoice}
                  onChange={(e) => set("typeChoice", e.target.value)}
                >
                  {EVENT_TYPES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                  <option value="Other">Other…</option>
                </Select>
                {f.typeChoice === "Other" && (
                  <Input
                    aria-label="Custom event type"
                    className="mt-2"
                    value={f.customType}
                    onChange={(e) => set("customType", e.target.value)}
                    placeholder="Housewarming"
                    maxLength={60}
                  />
                )}
              </Field>
              <Field
                label="Event date"
                htmlFor="date"
                error={show("date")}
                hint={
                  eventDate && today && eventDate >= today
                    ? `${diffDays(today, eventDate)} days from today`
                    : undefined
                }
              >
                <Input
                  id="date"
                  type="date"
                  value={eventDate}
                  min={today}
                  max={today ? addDays(today, 730) : undefined}
                  onChange={(e) => set("eventDate", e.target.value)}
                />
              </Field>
              <Field
                label="Total budget"
                htmlFor="budget"
                error={show("budget")}
                hint={budget >= 1e5 ? compactInr(budget) : undefined}
              >
                <div className="relative">
                  <span
                    className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[15px] text-subtle"
                    aria-hidden
                  >
                    ₹
                  </span>
                  <Input
                    id="budget"
                    inputMode="numeric"
                    autoComplete="off"
                    value={
                      f.budget ? Number(f.budget).toLocaleString("en-IN") : ""
                    }
                    onChange={(e) =>
                      set(
                        "budget",
                        e.target.value.replace(/[^\d]/g, "").slice(0, 10),
                      )
                    }
                    onBlur={() => setTouched(true)}
                    aria-invalid={!!show("budget")}
                    className="pl-8 tabular-nums"
                  />
                </div>
              </Field>
              <Field
                label="Guests"
                htmlFor="guests"
                error={show("guests")}
                hint={
                  budget && guests
                    ? `About ${inr(budget / guests)} per guest`
                    : undefined
                }
              >
                <div className="flex items-stretch gap-1.5">
                  <button
                    type="button"
                    aria-label="Fewer guests"
                    onClick={() => stepGuests(-10)}
                    className="focus-ring flex w-11 shrink-0 items-center justify-center rounded-[10px] border border-line-strong bg-surface text-[18px] text-fg hover:bg-surface-2"
                  >
                    −
                  </button>
                  <Input
                    id="guests"
                    inputMode="numeric"
                    autoComplete="off"
                    value={f.guests}
                    onChange={(e) =>
                      set(
                        "guests",
                        e.target.value.replace(/[^\d]/g, "").slice(0, 6),
                      )
                    }
                    aria-invalid={!!show("guests")}
                    className="text-center tabular-nums"
                  />
                  <button
                    type="button"
                    aria-label="More guests"
                    onClick={() => stepGuests(10)}
                    className="focus-ring flex w-11 shrink-0 items-center justify-center rounded-[10px] border border-line-strong bg-surface text-[18px] text-fg hover:bg-surface-2"
                  >
                    +
                  </button>
                </div>
              </Field>
            </div>

            <div className="border-t border-line">
              <button
                type="button"
                aria-expanded={showMore}
                aria-controls="prefs"
                onClick={() => setShowMore((x) => !x)}
                className="focus-ring flex min-h-12 w-full items-center justify-between px-6 text-left"
              >
                <span className="text-[15px] text-fg">
                  Preferences{" "}
                  <span className="text-subtle">
                    · city, timing, venue, food, priorities
                  </span>
                </span>
                <ChevronDown
                  className={cx(
                    "h-4 w-4 text-subtle transition-transform duration-200",
                    showMore && "rotate-180",
                  )}
                  aria-hidden
                />
              </button>
              {showMore && (
                <div
                  id="prefs"
                  className="animate-fade-in grid gap-x-6 gap-y-2 px-6 pb-2 sm:grid-cols-2 lg:grid-cols-4"
                >
                  <Field label="City" htmlFor="city" optional>
                    <Input
                      id="city"
                      value={f.city}
                      onChange={(e) => set("city", e.target.value)}
                      placeholder="Mumbai"
                      maxLength={60}
                      list="cities"
                    />
                    <datalist id="cities">
                      {[
                        "Mumbai",
                        "Delhi",
                        "Bengaluru",
                        "Hyderabad",
                        "Chennai",
                        "Kolkata",
                        "Pune",
                        "Ahmedabad",
                        "Jaipur",
                        "Goa",
                        "Udaipur",
                        "Lucknow",
                        "Kochi",
                        "Chandigarh",
                      ].map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                  </Field>
                  <Field
                    label="Guests arrive at"
                    htmlFor="start"
                    optional
                    hint="Anchors the event-day run of show"
                  >
                    <Input
                      id="start"
                      type="time"
                      value={f.startTime}
                      onChange={(e) => set("startTime", e.target.value)}
                    />
                  </Field>
                  <Field label="Venue" optional>
                    <Segmented<VenueSetting>
                      label="Venue setting"
                      value={f.venueSetting}
                      onChange={(v) => set("venueSetting", v)}
                      options={[
                        { value: "either", label: "Any" },
                        { value: "indoor", label: "Indoor" },
                        { value: "outdoor", label: "Outdoor" },
                      ]}
                    />
                  </Field>
                  <Field label="Food" optional>
                    <Segmented<FoodPref | "">
                      label="Food preference"
                      value={f.foodPref}
                      onChange={(v) => set("foodPref", v)}
                      options={[
                        { value: "", label: "Any" },
                        ...FOOD_PREFS.map((p) => ({
                          value: p,
                          label: FOOD_LABEL[p],
                        })),
                      ]}
                    />
                  </Field>
                  <Field
                    label="Priorities"
                    optional
                    className="sm:col-span-2"
                    hint="These get a bigger share of the budget"
                  >
                    <div className="flex flex-wrap gap-2">
                      {PRIORITIES.map((p) => (
                        <Chip
                          key={p}
                          selected={f.priorities.includes(p)}
                          onClick={() =>
                            set(
                              "priorities",
                              f.priorities.includes(p)
                                ? f.priorities.filter((x) => x !== p)
                                : [...f.priorities, p],
                            )
                          }
                        >
                          {p}
                        </Chip>
                      ))}
                    </div>
                  </Field>
                  <Field
                    label="Notes for the planners"
                    htmlFor="notes"
                    optional
                    className="sm:col-span-2"
                    hint={`${f.notes.length}/500`}
                  >
                    <Textarea
                      id="notes"
                      rows={2}
                      maxLength={500}
                      value={f.notes}
                      onChange={(e) => set("notes", e.target.value)}
                      placeholder="Theme, must-haves, things to avoid"
                    />
                  </Field>
                  <div className="flex flex-wrap items-center gap-2 pb-4 sm:col-span-2 lg:col-span-4">
                    <span className="text-[13px] text-subtle">Examples:</span>
                    {PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => applyPreset(p)}
                        className="focus-ring min-h-9 rounded-full px-2 text-[13px] text-brand hover:underline"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-col-reverse items-stretch gap-4 border-t border-line px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[13px] text-subtle">
                {mode?.mode === "gemini"
                  ? "Usually 30 to 90 seconds."
                  : "Demo mode takes about 8 seconds."}{" "}
                Saved only in this browser.
              </p>
              <Button type="submit" variant="primary" size="lg">
                Plan my event
              </Button>
            </div>
          </form>
        </Card>
      </div>
      <div className="mt-16">
      <TrustRow />
      <AboutBento />
      </div>
      <div className="mx-auto max-w-[1080px] px-4 pb-24 sm:px-6">

        {recent.length > 0 && (
          <section className="mt-16" aria-labelledby="recent-h">
            <div className="flex items-baseline justify-between">
              <h2 id="recent-h" className="t-headline text-fg">
                Continue planning
              </h2>
              <Link
                href="/events"
                className="focus-ring rounded text-[15px] text-brand hover:underline"
              >
                All events
              </Link>
            </div>
            <ul className="mt-4 divide-y divide-line rounded-xl border border-line bg-surface">
              {recent.map((e) => (
                <li key={e.id}>
                  <Link
                    href={`/event/${e.id}`}
                    className="focus-ring group flex min-h-14 items-center justify-between gap-4 px-5 py-3 hover:bg-surface-2/60"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] text-fg">
                        {e.name}
                      </span>
                      <span className="block text-[13px] text-muted tabular-nums">
                        {formatDate(e.input.eventDate)} ·{" "}
                        {compactInr(e.input.budget)}
                      </span>
                    </span>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-subtle transition-transform group-hover:translate-x-0.5"
                      aria-hidden
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
