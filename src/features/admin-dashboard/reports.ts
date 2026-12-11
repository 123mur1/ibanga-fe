/**
 * Report builder for the administrator dashboard: one report model, three file formats.
 *
 * Every file carries the same metadata block, so any figure can be traced: report name, period as
 * an ISO 8601 interval, time zone, currency (ISO 4217), generation time (ISO 8601 with offset),
 * the preparer and the data source. Dates in rows are ISO 8601 (YYYY-MM-DD or full timestamps);
 * amounts are plain numbers in RWF so spreadsheets can total them.
 */
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { PAYMENT_METHOD_LABEL, type Booking } from "@/lib/types";
import {
  CURRENCY,
  TIME_ZONE_LABEL,
  isoInterval,
  type Period,
} from "./metrics";

export type Cell = string | number | null | undefined;
export type ReportSection = { title: string; note?: string; columns: string[]; rows: Cell[][] };
export type Report = { kind: string; title: string; period: Period; preparedBy: string; sections: ReportSection[] };

/** "2026-12-11T14:03:22+02:00": ISO 8601 in Kigali local time with its offset. */
export function kigaliTimestamp(date = new Date()): string {
  return `${new Date(date.getTime() + 2 * 3_600_000).toISOString().slice(0, 19)}+02:00`;
}

/** ISO 8601 timestamp of a stored value, in Kigali time; empty when missing. */
export function isoStamp(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : kigaliTimestamp(date);
}

function metadata(report: Report): [string, string][] {
  return [
    ["Report", `iBanga — ${report.title}`],
    ["Reporting period", `${isoInterval(report.period)} (${report.period.label})`],
    ["Comparison period", report.period.previous ? isoInterval(report.period.previous) : "None (all time)"],
    ["Time zone", TIME_ZONE_LABEL],
    ["Currency", `${CURRENCY} (Rwandan franc, ISO 4217). Amounts are whole francs.`],
    ["Date format", "ISO 8601 (YYYY-MM-DD; timestamps with UTC offset)"],
    ["Generated", kigaliTimestamp()],
    ["Prepared by", report.preparedBy],
    ["Source", "iBanga marketplace records at the time of export"],
  ];
}

const fileStem = (report: Report) => `ibanga-${report.kind}-${report.period.start}_${report.period.end}`;

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

// --- CSV (RFC 4180, UTF-8 with BOM, CRLF) ---------------------------------------------------------

function csvCell(value: Cell) {
  const text = value === null || value === undefined ? "" : String(value);
  // Neutralise spreadsheet formula injection from user-entered text.
  const safe = typeof value === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function downloadCsv(report: Report) {
  const lines: Cell[][] = [...metadata(report), []];
  for (const section of report.sections) {
    lines.push([section.title]);
    if (section.note) lines.push([section.note]);
    lines.push(section.columns, ...section.rows, []);
  }
  const csv = lines.map((row) => row.map(csvCell).join(",")).join("\r\n");
  save(new Blob(["﻿", csv], { type: "text/csv;charset=utf-8" }), `${fileStem(report)}.csv`);
}

// --- Excel (SpreadsheetML 2003: opens in Excel, LibreOffice and Google Sheets) --------------------

const xml = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const sheetName = (title: string, used: Set<string>) => {
  let name = title.replace(/[\\/?*[\]:]/g, " ").slice(0, 31).trim() || "Sheet";
  let counter = 2;
  while (used.has(name)) name = `${name.slice(0, 28)} ${counter++}`;
  used.add(name);
  return name;
};
const xmlCell = (value: Cell, style?: string) => {
  const styleAttr = style ? ` ss:StyleID="${style}"` : "";
  if (typeof value === "number" && Number.isFinite(value)) return `<Cell${styleAttr}><Data ss:Type="Number">${value}</Data></Cell>`;
  return `<Cell${styleAttr}><Data ss:Type="String">${xml(value === null || value === undefined ? "" : String(value))}</Data></Cell>`;
};

export function downloadExcel(report: Report) {
  const used = new Set<string>();
  const about = `<Worksheet ss:Name="${sheetName("About this report", used)}"><Table><Column ss:Width="140"/><Column ss:Width="420"/>${metadata(report)
    .map(([key, value]) => `<Row>${xmlCell(key, "label")}${xmlCell(value)}</Row>`)
    .join("")}</Table></Worksheet>`;
  const sheets = report.sections
    .map((section) => {
      const widths = section.columns.map(() => `<Column ss:Width="120"/>`).join("");
      const note = section.note ? `<Row>${xmlCell(section.note, "note")}</Row>` : "";
      return `<Worksheet ss:Name="${sheetName(section.title, used)}"><Table>${widths}<Row>${xmlCell(section.title, "title")}</Row>${note}<Row>${section.columns
        .map((column) => xmlCell(column, "header"))
        .join("")}</Row>${section.rows.map((row) => `<Row>${section.columns.map((_, index) => xmlCell(row[index])).join("")}</Row>`).join("")}</Table>
<WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel"><FreezePanes/><SplitHorizontal>${section.note ? 3 : 2}</SplitHorizontal><TopRowBottomPane>${section.note ? 3 : 2}</TopRowBottomPane></WorksheetOptions></Worksheet>`;
    })
    .join("");
  const workbook = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet" xmlns:x="urn:schemas-microsoft-com:office:excel">
<Styles>
<Style ss:ID="title"><Font ss:Bold="1" ss:Size="13" ss:Color="#122832"/></Style>
<Style ss:ID="note"><Font ss:Italic="1" ss:Color="#4D6470"/></Style>
<Style ss:ID="label"><Font ss:Bold="1" ss:Color="#122832"/></Style>
<Style ss:ID="header"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#00628B" ss:Pattern="Solid"/></Style>
</Styles>
${about}${sheets}
</Workbook>`;
  save(new Blob([workbook], { type: "application/vnd.ms-excel" }), `${fileStem(report)}.xls`);
}

// --- PDF (A4 landscape) ---------------------------------------------------------------------------

export function downloadPdf(report: Report) {
  const pdf = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 36;

  pdf.setFillColor(0, 98, 139);
  pdf.rect(0, 0, pageWidth, 64, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(18);
  pdf.text(`iBanga — ${report.title}`, margin, 30);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9.5);
  pdf.text(`${report.period.label} · ${isoInterval(report.period)} · ${TIME_ZONE_LABEL} · Amounts in ${CURRENCY}`, margin, 48);

  autoTable(pdf, {
    startY: 80,
    margin: { left: margin, right: margin },
    theme: "plain",
    body: metadata(report),
    styles: { font: "helvetica", fontSize: 8.5, cellPadding: 2.5, textColor: [18, 40, 50] },
    columnStyles: { 0: { fontStyle: "bold", cellWidth: 120, textColor: [77, 100, 112] } },
  });

  for (const section of report.sections) {
    const lastY = (pdf as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 80;
    let y = lastY + 24;
    if (y > pageHeight - 110) {
      pdf.addPage();
      y = margin + 10;
    }
    pdf.setTextColor(18, 40, 50);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(12);
    pdf.text(section.title, margin, y);
    if (section.note) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8.5);
      pdf.setTextColor(77, 100, 112);
      pdf.text(section.note, margin, y + 12, { maxWidth: pageWidth - margin * 2 });
    }
    const numeric = section.columns.map((_, index) => section.rows.length > 0 && section.rows.every((row) => row[index] === "" || row[index] === null || row[index] === undefined || typeof row[index] === "number"));
    autoTable(pdf, {
      startY: y + (section.note ? 20 : 8),
      margin: { left: margin, right: margin, top: margin, bottom: margin },
      head: [section.columns],
      body: section.rows.length
        ? section.rows.map((row) => section.columns.map((_, index) => {
          const value = row[index];
          return typeof value === "number" ? value.toLocaleString("en-GB", { maximumFractionDigits: 2 }) : String(value ?? "");
        }))
        : [[{ content: "No records in this period.", colSpan: section.columns.length, styles: { textColor: [77, 100, 112], fontStyle: "italic" } }]],
      styles: { font: "helvetica", fontSize: 7.5, cellPadding: 3.5, overflow: "linebreak", valign: "middle", textColor: [18, 40, 50], lineColor: [213, 224, 231], lineWidth: 0.4 },
      headStyles: { fillColor: [0, 98, 139], textColor: 255, fontStyle: "bold" },
      alternateRowStyles: { fillColor: [238, 242, 245] },
      columnStyles: Object.fromEntries(numeric.map((isNumber, index) => [index, { halign: isNumber ? "right" : "left" }])),
    });
  }

  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    pdf.setPage(page);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.5);
    pdf.setTextColor(77, 100, 112);
    pdf.text(`Generated ${kigaliTimestamp()} · Confidential — for iBanga administrators`, margin, pageHeight - 16);
    pdf.text(`Page ${page} of ${pages}`, pageWidth - margin, pageHeight - 16, { align: "right" });
  }
  pdf.save(`${fileStem(report)}.pdf`);
}

// --- Row helpers shared by report builders --------------------------------------------------------

export function bookingRow(booking: Booking, names: { importer: string; owner: string; plate: string }): Cell[] {
  return [
    booking.id,
    isoStamp(booking.createdAt),
    booking.status,
    booking.cargoType,
    booking.cargoWeight,
    names.importer,
    names.owner,
    names.plate,
    booking.pickupCity || booking.pickupLocation,
    booking.pickupCountry ?? "",
    booking.destinationCity || booking.destination,
    booking.destinationCountry ?? "",
    booking.pickupDate?.slice(0, 10) ?? "",
    booking.expectedDeliveryDate?.slice(0, 10) ?? "",
    booking.distanceKm ?? "",
    booking.agreedPriceRwf ?? "",
    booking.payment ? PAYMENT_METHOD_LABEL[booking.payment.method] ?? booking.payment.method : "",
    booking.payment?.status ?? "",
    booking.payment?.amountRwf ?? "",
    booking.payment?.commissionRwf ?? "",
  ];
}

export const BOOKING_COLUMNS = [
  "Booking ID",
  "Created (ISO 8601)",
  "Status",
  "Cargo type",
  "Cargo weight",
  "Importer",
  "Truck owner",
  "Plate number",
  "Pickup",
  "Pickup country",
  "Destination",
  "Destination country",
  "Pickup date",
  "Expected delivery",
  "Distance (km)",
  "Agreed price (RWF)",
  "Payment method",
  "Payment status",
  "Amount paid (RWF)",
  "Commission (RWF)",
];
