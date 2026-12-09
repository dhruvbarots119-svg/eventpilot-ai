import { ImageResponse } from "next/og";

export const alt = "EventPilot AI — Plan an event in under a minute";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Open Graph card: plain type on near-white, one accent. */
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 96, background: "#fbfbfd", color: "#1d1d1f" }}>
        <div style={{ fontSize: 28, color: "#6e6e73", letterSpacing: -0.3 }}>EventPilot AI</div>
        <div style={{ fontSize: 84, fontWeight: 600, letterSpacing: -2.6, lineHeight: 1.05, marginTop: 20 }}>Plan an event in under a minute.</div>
        <div style={{ fontSize: 30, color: "#515154", marginTop: 28 }}>Mastermind plans. Workhorse builds. Devil’s Advocate checks.</div>
        <div style={{ width: 72, height: 6, background: "#0071e3", borderRadius: 3, marginTop: 44 }} />
      </div>
    ),
    size,
  );
}
