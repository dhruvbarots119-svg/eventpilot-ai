// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/" }));

const fetchMock = vi.fn<(url: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(async () => Response.json({ mode: "demo", model: null }));
beforeEach(() => {
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("NewPlan form", () => {
  it("labels every required field", async () => {
    const { default: NewPlan } = await import("@/components/NewPlan");
    render(<NewPlan />);
    for (const name of [/event type/i, /event date/i, /total budget/i, /guests/i]) expect(screen.getAllByLabelText(name).length).toBeGreaterThan(0);
  });

  it("shows a helpful error and does not call the agents for an invalid budget", async () => {
    const { default: NewPlan } = await import("@/components/NewPlan");
    render(<NewPlan />);
    const budget = screen.getByLabelText(/total budget/i);
    await userEvent.clear(budget);
    await userEvent.type(budget, "50");
    await userEvent.click(screen.getByRole("button", { name: /plan my event/i }));
    expect(await screen.findByText(/at least ₹1,000/)).toBeTruthy();
    expect(fetchMock.mock.calls.some((c) => String(c[0]).includes("/api/plan") && c[1]?.method === "POST")).toBe(false);
  });
});
