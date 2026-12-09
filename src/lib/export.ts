// CSV and iCalendar (.ics) exports. Pure functions + a browser download helper.

import { addDays } from "./dates";
import type { SavedEvent } from "./types";

/** File-name-safe slug. */
export function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "event";
}

// ---------- CSV ----------

/** Builds CSV text; cells starting with = + - @ are escaped against formula injection. */
export function toCSV(rows: (string | number)[][]): string {
  const cell = (v: string | number) => {
    const s = String(v ?? "");
    // Neutralise spreadsheet formula injection, then quote if needed.
    const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d/.test(s) ? `'${s}` : s;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

/** Schedule as CSV. */
export const scheduleCSV = (e: SavedEvent) =>
  toCSV([["Date", "Start", "End", "Activity", "Owner", "Notes"], ...e.plan.schedule.map((s) => [s.date, s.start, s.end, s.title, s.owner, s.notes])]);

/** Budget as CSV, with a total row. */
export const budgetCSV = (e: SavedEvent) => {
  const total = e.plan.budget.reduce((s, b) => s + b.amount, 0);
  return toCSV([
    ["Category", "Amount (INR)", "Share %", "Per guest (INR)", "Notes"],
    ...e.plan.budget.map((b) => [b.category, b.amount, ((b.amount / Math.max(1, total)) * 100).toFixed(1), Math.round(b.amount / Math.max(1, e.input.guests)), b.notes]),
    ["Total", total, "100.0", Math.round(total / Math.max(1, e.input.guests)), ""],
  ]);
};

/** Checklist as CSV, with done state. */
export const checklistCSV = (e: SavedEvent) =>
  toCSV([["Done", "Task", "Due", "Category", "Priority"], ...e.plan.checklist.map((c) => [c.id && e.done[c.id] ? "yes" : "no", c.task, c.due, c.category, c.priority])]);

// ---------- iCalendar ----------

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const d8 = (date: string) => date.replace(/-/g, "");
const dt = (date: string, time: string) => `${d8(date)}T${time.replace(":", "")}00`;

/** Fold lines longer than 75 octets per RFC 5545. */
function fold(line: string) {
  const out: string[] = [];
  let cur = "";
  for (const ch of line) {
    if (new TextEncoder().encode(cur + ch).length > 74) {
      out.push(cur);
      cur = " " + ch;
    } else cur += ch;
  }
  out.push(cur);
  return out.join("\r\n");
}

/** Schedule blocks become timed events (floating local time); open checklist items become all-day reminders. */
export function toICS(e: SavedEvent, opts: { includeTasks?: boolean; now?: Date } = {}): string {
  const stamp = (opts.now ?? new Date()).toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//EventPilot AI//Planner//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${esc(e.name)}`];
  for (const [i, s] of e.plan.schedule.entries()) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.id}-s-${s.id ?? i}@eventpilot.ai`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${dt(s.date, s.start)}`,
      `DTEND:${dt(s.date, s.end)}`,
      `SUMMARY:${esc(s.title)}`,
      `DESCRIPTION:${esc([s.owner && `Owner: ${s.owner}`, s.notes].filter(Boolean).join("\n"))}`,
      ...(e.input.city ? [`LOCATION:${esc(e.input.city)}`] : []),
      "END:VEVENT",
    );
  }
  if (opts.includeTasks !== false) {
    for (const [i, c] of e.plan.checklist.entries()) {
      if (c.id && e.done[c.id]) continue;
      lines.push(
        "BEGIN:VEVENT",
        `UID:${e.id}-t-${c.id ?? i}@eventpilot.ai`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${d8(c.due)}`,
        `DTEND;VALUE=DATE:${d8(addDays(c.due, 1))}`,
        `SUMMARY:${esc(`☐ ${c.task}`)}`,
        `DESCRIPTION:${esc(`${c.category} · ${c.priority} priority · ${e.name}`)}`,
        "TRANSP:TRANSPARENT",
        "END:VEVENT",
      );
    }
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

// ---------- Download ----------

/** Triggers a browser download of text content. */
export function download(filename: string, content: string, mime: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------- Google Calendar ----------

/** "Add to Google Calendar" link for one schedule block (floating local time, like the .ics export). */
export function googleCalendarUrl(e: Pick<SavedEvent, "name" | "input">, s: { date: string; start: string; end: string; title: string; owner?: string; notes?: string }): string {
  const t = (d: string, hm: string) => `${d.replace(/-/g, "")}T${hm.replace(":", "")}00`;
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `${s.title} · ${e.name}`,
    dates: `${t(s.date, s.start)}/${t(s.date, s.end)}`,
    details: [s.owner && `Owner: ${s.owner}`, s.notes, "Planned with EventPilot AI"].filter(Boolean).join("\n"),
  });
  if (e.input.city) params.set("location", e.input.city);
  return `https://calendar.google.com/calendar/render?${params}`;
}

/** Google Maps search link for venue ideas near the event city (no API key needed). */
export function googleMapsSearchUrl(eventType: string, city?: string): string {
  const q = `${eventType} venues${city ? ` in ${city}` : ""}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}
