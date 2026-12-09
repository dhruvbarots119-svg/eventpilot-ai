"use client";

// Saved events live in localStorage: no account or database needed, nothing leaves the browser.

import { useSyncExternalStore } from "react";
import { uid } from "./plan";
import type { EventInput, RunResult, SavedEvent, Step } from "./types";

const KEY = "eventpilot:events:v2";
const EMPTY: SavedEvent[] = [];
let cache: { raw: string | null; list: SavedEvent[] } = { raw: null, list: EMPTY };
const listeners = new Set<() => void>();

function read(): SavedEvent[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return EMPTY;
  }
  if (raw === cache.raw) return cache.list;
  let list: SavedEvent[] = EMPTY;
  try {
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) list = parsed.filter((e) => e && e.version === 2 && e.id && e.plan);
  } catch {}
  cache = { raw, list };
  return list;
}

/** Thrown when localStorage is full. */
export class StorageFullError extends Error {}

function write(list: SavedEvent[]) {
  const raw = JSON.stringify(list);
  try {
    localStorage.setItem(KEY, raw);
  } catch {
    throw new StorageFullError("Browser storage is full. Delete an old event and try again.");
  }
  cache = { raw, list };
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => e.key === KEY && cb();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

/** All saved events, newest first. Empty during SSR/hydration: check `useHydrated()` before showing "not found". */
export function useEvents(): SavedEvent[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

/** React hook: one saved event by id. */
export function useEvent(id: string): SavedEvent | undefined {
  return useEvents().find((e) => e.id === id);
}

const noop = () => () => {};
/** React hook: true once the client has hydrated (localStorage is readable). */
export function useHydrated() {
  return useSyncExternalStore(noop, () => true, () => false);
}

/** Default event name, e.g. "Wedding · Jaipur". */
function defaultName(input: EventInput) {
  return input.city ? `${input.eventType} · ${input.city}` : input.eventType;
}

/** Saves a finished run as a new event and returns it. */
export function createEvent(input: EventInput, run: RunResult, steps: Step[], name?: string): SavedEvent {
  const now = Date.now();
  const ev: SavedEvent = {
    id: uid() + uid().slice(0, 4),
    version: 2,
    name: name || defaultName(input),
    createdAt: now,
    updatedAt: now,
    input,
    brief: run.brief,
    plan: run.plan,
    issues: run.issues,
    meta: run.meta,
    steps,
    done: {},
    refinements: [],
  };
  write([ev, ...read()]);
  return ev;
}

/** Applies an update to a saved event. */
export function updateEvent(id: string, fn: (e: SavedEvent) => SavedEvent) {
  write(read().map((e) => (e.id === id ? { ...fn(e), updatedAt: Date.now() } : e)));
}

/** Deletes a saved event. */
export function deleteEvent(id: string) {
  write(read().filter((e) => e.id !== id));
}

/** Restores a deleted event (undo). */
export function restoreEvent(ev: SavedEvent) {
  write([ev, ...read().filter((e) => e.id !== ev.id)]);
}

/** Copies an event under a new id. */
export function duplicateEvent(id: string): SavedEvent | undefined {
  const src = read().find((e) => e.id === id);
  if (!src) return;
  const copy: SavedEvent = { ...structuredClone(src), id: uid() + uid().slice(0, 4), name: `${src.name} (copy)`, createdAt: Date.now(), updatedAt: Date.now() };
  write([copy, ...read()]);
  return copy;
}

/** Saves an event received from a share link. */
export function importEvent(ev: Omit<SavedEvent, "id" | "createdAt" | "updatedAt">): SavedEvent {
  const now = Date.now();
  const saved: SavedEvent = { ...ev, id: uid() + uid().slice(0, 4), createdAt: now, updatedAt: now };
  write([saved, ...read()]);
  return saved;
}
