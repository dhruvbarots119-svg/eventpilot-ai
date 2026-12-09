import { describe, expect, it } from "vitest";
import { parseEventInput } from "@/lib/schema";
import { addDays, serverToday } from "@/lib/dates";

const base = () => ({ eventType: "Birthday", eventDate: addDays(serverToday(), 30), budget: "50000", guests: 40 });

describe("parseEventInput", () => {
  it("accepts and normalises valid input", () => {
    const r = parseEventInput({ ...base(), priorities: ["Food", "Food"], startTime: "" });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.budget).toBe(50000);
      expect(r.data.priorities).toEqual(["Food"]);
      expect(r.data.startTime).toBeUndefined();
    }
  });
  it("rejects past dates, tiny budgets and far-future dates", () => {
    expect(parseEventInput({ ...base(), eventDate: addDays(serverToday(), -2) }).ok).toBe(false);
    expect(parseEventInput({ ...base(), budget: 10 }).ok).toBe(false);
    expect(parseEventInput({ ...base(), eventDate: addDays(serverToday(), 800) }).ok).toBe(false);
  });
  it("ignores a client 'today' that is far from the server's date", () => {
    const r = parseEventInput({ ...base(), today: "2001-01-01" });
    expect(r.ok && r.data.today).toBe(serverToday());
  });
});
