import { describe, expect, it } from "vitest";
import { budgetCSV, checklistCSV, slug, toCSV, toICS } from "@/lib/export";
import { decodeShare, shareUrl } from "@/lib/share";
import { goodPlan, savedEvent } from "./fixtures";

describe("CSV", () => {
  it("quotes fields and neutralises spreadsheet formulas", () => {
    const csv = toCSV([["a,b", 'say "hi"', "=SUM(A1)", 5]]);
    expect(csv).toContain('"a,b"');
    expect(csv).toContain('"say ""hi"""');
    expect(csv).not.toMatch(/(^|,)=SUM/);
  });

  it("exports budget with a matching total row and checklist status", () => {
    const ev = savedEvent();
    expect(budgetCSV(ev)).toMatch(/900000/);
    const rows = checklistCSV(ev).split(/\r?\n/);
    expect(rows.find((r) => r.includes("Book the venue"))).toMatch(/^yes,/);
  });

  it("slugs names", () => {
    expect(slug("Wedding · Jaipur!")).toBe("wedding-jaipur");
  });
});

describe("ICS", () => {
  const ics = toICS(savedEvent(), { includeTasks: true, now: new Date("2026-12-09T00:00:00Z") });
  it("is a valid calendar with CRLF line endings", () => {
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
    expect(ics.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });
  it("includes schedule blocks and only open tasks", () => {
    expect(ics).toContain("DTSTART:20270124T180000");
    expect(ics).not.toContain("Book the venue"); // c1 is done
    expect(ics).toContain("Finalise caterer");
    expect(ics.match(/BEGIN:VEVENT/g)?.length).toBe(goodPlan().schedule.length + goodPlan().checklist.length - 1);
  });
});

describe("share links", () => {
  it("round-trips a plan through the URL hash", () => {
    const ev = savedEvent();
    const url = shareUrl(ev, "https://example.com");
    const back = decodeShare(new URL(url).hash);
    expect(back?.name).toBe(ev.name);
    expect(back?.plan).toEqual(ev.plan);
  });
  it("rejects broken links", () => {
    expect(decodeShare("#d=garbage")).toBeNull();
    expect(decodeShare("")).toBeNull();
  });
});

describe("Google Calendar link", () => {
  it("builds a template URL with dates, title and location", async () => {
    const { googleCalendarUrl } = await import("@/lib/export");
    const ev = savedEvent();
    const u = new URL(googleCalendarUrl(ev, ev.plan.schedule[2]));
    expect(u.origin + u.pathname).toBe("https://calendar.google.com/calendar/render");
    expect(u.searchParams.get("action")).toBe("TEMPLATE");
    expect(u.searchParams.get("dates")).toBe("20270124T180000/20270124T220000");
    expect(u.searchParams.get("text")).toContain("Ceremony and dinner");
    expect(u.searchParams.get("location")).toBe("Jaipur");
  });
});
