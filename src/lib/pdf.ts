// Client-side PDF export. jsPDF's built-in fonts have no ₹ glyph, so amounts use "Rs.".

import type { SavedEvent } from "./types";
import { logisticsEstimates } from "./logistics";
import { formatDate } from "./dates";

const rs = (n: number) => "Rs. " + Math.round(n).toLocaleString("en-IN");
// Keep to characters the built-in Helvetica (WinAnsi) can draw.
const clean = (t: string) =>
  t
    .replace(/₹\s?/g, "Rs. ")
    .replace(/≥/g, ">=")
    .replace(/≤/g, "<=")
    .replace(/→/g, "->")
    .replace(/[^\x09\x0A\x20-\x7E\xA0-\xFF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026]/g, "");
const INDIGO: [number, number, number] = [79, 70, 229];
const SLATE: [number, number, number] = [71, 85, 105];

/** Renders the plan as a PDF report with jsPDF and downloads it (browser only). */
export async function downloadPdf(ev: SavedEvent) {
  const { jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");
  const { input, plan, meta } = ev;
  const issues = ev.issues.filter((i) => i.source !== "user");
  const isDone = (i: number) => Boolean(plan.checklist[i]?.id && ev.done[plan.checklist[i].id!]);

  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const M = 40;
  let y = M;
  const lastY = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  const heading = (text: string) => {
    if (y > 740) {
      doc.addPage();
      y = M;
    }
    doc.setFont("helvetica", "bold").setFontSize(13).setTextColor(15, 23, 42).text(text, M, y);
    y += 10;
  };

  // Header band
  doc.setFillColor(...INDIGO).rect(0, 0, W, 78, "F");
  doc.setTextColor(255).setFont("helvetica", "bold").setFontSize(20).text("EventPilot AI", M, 36);
  doc.setFont("helvetica", "normal").setFontSize(11).text(clean(ev.name), M, 56);
  doc.setFontSize(9).text(`Generated ${formatDate(input.today)} · ${meta.mode === "gemini" ? `Gemini (${meta.model})` : "Demo mode"}`, W - M, 56, { align: "right" });
  y = 104;

  // Summary
  autoTable(doc, {
    startY: y,
    theme: "plain",
    styles: { fontSize: 10, cellPadding: 4 },
    columnStyles: { 0: { fontStyle: "bold", textColor: SLATE, cellWidth: 120 } },
    body: [
      ["Event", clean(input.eventType)],
      ["Date", formatDate(input.eventDate) + (input.startTime ? `, guests arrive ${input.startTime}` : "")],
      ...(input.city ? [["City", clean(input.city)]] : []),
      ...(input.venueSetting && input.venueSetting !== "either" ? [["Venue", input.venueSetting === "outdoor" ? "Outdoor" : "Indoor"]] : []),
      ...(input.foodPref ? [["Food", { veg: "Vegetarian", "non-veg": "Non-vegetarian", mixed: "Veg + non-veg", jain: "Jain" }[input.foodPref]]] : []),
      ["Budget", rs(input.budget)],
      ["Guests", String(input.guests)],
      ["Quality checks", `${meta.issuesCaught} issues caught, ${meta.issuesFixed} fixed over ${meta.revisionRounds} revision round(s)`],
    ],
  });
  y = lastY() + 24;

  // Schedule
  heading("Schedule");
  autoTable(doc, {
    startY: y,
    head: [["Date", "Time", "Activity", "Owner"]],
    body: plan.schedule.map((s) => [formatDate(s.date), `${s.start}-${s.end}`, clean(s.notes ? `${s.title}\n${s.notes}` : s.title), clean(s.owner)]),
    headStyles: { fillColor: INDIGO },
    styles: { fontSize: 9, cellPadding: 5 },
    columnStyles: { 0: { cellWidth: 80 }, 1: { cellWidth: 70 } },
  });
  y = lastY() + 24;

  // Budget with bars
  heading("Budget split");
  const total = plan.budget.reduce((s, b) => s + b.amount, 0);
  const max = Math.max(1, ...plan.budget.map((b) => b.amount));
  autoTable(doc, {
    startY: y,
    head: [["Category", "Amount", "%", ""]],
    body: [...plan.budget.map((b) => [clean(b.category), rs(b.amount), ((b.amount / Math.max(1, total)) * 100).toFixed(1) + "%", ""]), ["Total", rs(total), "100%", ""]],
    headStyles: { fillColor: INDIGO },
    styles: { fontSize: 9, cellPadding: 5 },
    columnStyles: { 1: { halign: "right", cellWidth: 90 }, 2: { halign: "right", cellWidth: 50 }, 3: { cellWidth: 160 } },
    didParseCell: (d) => {
      if (d.section === "body" && d.row.index === plan.budget.length) d.cell.styles.fontStyle = "bold";
    },
    didDrawCell: (d) => {
      if (d.section === "body" && d.column.index === 3 && d.row.index < plan.budget.length) {
        const w = ((d.cell.width - 10) * plan.budget[d.row.index].amount) / max;
        doc.setFillColor(...INDIGO).roundedRect(d.cell.x + 5, d.cell.y + d.cell.height / 2 - 3, Math.max(2, w), 6, 2, 2, "F");
      }
    },
  });
  y = lastY() + 24;

  // Checklist
  heading("Checklist");
  autoTable(doc, {
    startY: y,
    head: [["", "Task", "Due", "Priority"]],
    body: plan.checklist.map((c, i) => [isDone(i) ? "x" : "", clean(c.category ? `${c.task}\n${c.category}` : c.task), formatDate(c.due), c.priority]),
    headStyles: { fillColor: INDIGO },
    styles: { fontSize: 9, cellPadding: 5 },
    columnStyles: { 0: { cellWidth: 24, textColor: [255, 255, 255] }, 2: { cellWidth: 80 }, 3: { cellWidth: 60 } },
    didDrawCell: (d) => {
      if (d.section === "body" && d.column.index === 0) {
        const x = d.cell.x + 7;
        const yy = d.cell.y + 6;
        doc.setDrawColor(...SLATE).setLineWidth(0.8).rect(x, yy, 10, 10);
        if (isDone(d.row.index)) {
          doc.setDrawColor(5, 150, 105).setLineWidth(1.5).line(x + 2, yy + 5, x + 4.5, yy + 8).line(x + 4.5, yy + 8, x + 8.5, yy + 2);
        }
      }
    },
  });
  y = lastY() + 24;

  // Logistics
  heading("Logistics estimates");
  autoTable(doc, {
    startY: y,
    head: [["Item", "Estimate", "Basis"]],
    body: logisticsEstimates(input, plan).map((l) => [l.label, l.value, l.basis]),
    headStyles: { fillColor: INDIGO },
    styles: { fontSize: 9, cellPadding: 5 },
    columnStyles: { 1: { cellWidth: 80 } },
  });
  y = lastY() + 24;

  // Issues
  if (issues.length) {
    heading("Issues caught by Devil's Advocate & code checks");
    autoTable(doc, {
      startY: y,
      head: [["Source", "Issue", "How it was fixed", "Status"]],
      body: issues.map((i) => [i.source === "code" ? "Code check" : "Devil's Advocate", clean(i.message), clean(i.fix ?? "-"), i.status]),
      headStyles: { fillColor: [225, 29, 72] },
      styles: { fontSize: 8, cellPadding: 4 },
      columnStyles: { 0: { cellWidth: 70 }, 3: { cellWidth: 55 } },
    });
  }

  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p).setFontSize(8).setTextColor(148, 163, 184).text(`EventPilot AI · page ${p} of ${pages}`, W / 2, doc.internal.pageSize.getHeight() - 20, { align: "center" });
  }

  const slug = ev.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  doc.save(`eventpilot-${slug}-${input.eventDate}.pdf`);
}
