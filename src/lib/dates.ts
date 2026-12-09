// Date helpers that work on plain "YYYY-MM-DD" strings, so no timezone can shift a day.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** True for a valid YYYY-MM-DD calendar date. */
export function isDate(s: unknown): s is string {
  if (typeof s !== "string" || !DATE_RE.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** True for a valid HH:MM 24-hour time. */
export function isTime(s: unknown): s is string {
  return typeof s === "string" && TIME_RE.test(s);
}

/** HH:MM → minutes since midnight. */
export function toMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

/** Minutes since midnight → HH:MM (clamped to the day). */
export function fromMinutes(n: number): string {
  const c = Math.max(0, Math.min(23 * 60 + 59, Math.round(n)));
  return `${String(Math.floor(c / 60)).padStart(2, "0")}:${String(c % 60).padStart(2, "0")}`;
}

/** Adds days to a YYYY-MM-DD date (UTC-safe). */
export function addDays(date: string, days: number): string {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Whole days from date a to date b. */
export function diffDays(a: string, b: string): number {
  // b - a in whole days
  return Math.round(
    (new Date(b + "T00:00:00Z").getTime() - new Date(a + "T00:00:00Z").getTime()) / 86_400_000,
  );
}

/** Clamps a date into [min, max]. */
export function clampDate(d: string, min: string, max: string): string {
  if (d < min) return min;
  if (d > max) return max;
  return d;
}

/** Formats a date for display, e.g. "7 Feb 2027". */
export function formatDate(d: string): string {
  if (!isDate(d)) return d;
  return new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Today on the server (UTC) as YYYY-MM-DD. */
export function serverToday(): string {
  return new Date().toISOString().slice(0, 10);
}
