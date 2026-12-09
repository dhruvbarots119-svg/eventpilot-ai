// Share links carry the whole plan, compressed, in the URL hash. Nothing is stored on a server.

import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from "lz-string";
import type { SavedEvent } from "./types";

type SharePayload = Pick<SavedEvent, "name" | "input" | "brief" | "plan" | "issues" | "meta">;

/** Builds a share link with the whole plan compressed into the URL fragment (never sent to the server). */
export function shareUrl(ev: SavedEvent, origin: string) {
  const payload: SharePayload & { v: 2 } = { v: 2, name: ev.name, input: ev.input, brief: ev.brief, plan: ev.plan, issues: ev.issues, meta: ev.meta };
  return `${origin}/share#d=${compressToEncodedURIComponent(JSON.stringify(payload))}`;
}

/** Decodes a share-link fragment; returns null for anything malformed. */
export function decodeShare(hash: string): SharePayload | null {
  const m = hash.match(/[#&]d=([^&]+)/);
  if (!m) return null;
  try {
    const json = decompressFromEncodedURIComponent(m[1]);
    if (!json) return null;
    const p = JSON.parse(json);
    if (p?.v !== 2 || !p.plan || !Array.isArray(p.plan.schedule) || !Array.isArray(p.plan.budget) || !Array.isArray(p.plan.checklist) || !p.input?.eventDate) return null;
    return { name: String(p.name ?? p.input.eventType), input: p.input, brief: p.brief ?? { summary: "", assumptions: [], tasks: [] }, plan: p.plan, issues: p.issues ?? [], meta: p.meta };
  } catch {
    return null;
  }
}
