import * as XLSX from "xlsx";
import {
  formatDateHeaderId,
  formatDateLongId,
  formatDateRangeLabelId,
  formatMinutesToHHMM,
  formatRupiah,
} from "./date-utils";
import { assignOverlapLanes, computeDynamicHourBounds } from "./schedule-engine";
import type { CalendarEvent, HonorSummary, SupervisorRecap } from "./types";

function triggerBrowserDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sanitizeFileSlug(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "jadwal"
  );
}

function csvEscape(val: string | number): string {
  const s = String(val ?? "");
  if (/[",;\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Generates CSV string for supervisor recap (STRICTLY NO phone numbers or bank accounts).
 */
export function buildRecapCsvString(recaps: SupervisorRecap[]): string {
  const headers = [
    "No",
    "NIM",
    "Nama Pengawas",
    "Total Penugasan",
    "Reguler",
    "Internasional (INT)",
    "Honor Reguler (Rp)",
    "Honor INT (Rp)",
    "Estimasi Total Honor (Rp)",
    "Status Bentrok",
    "Jumlah Pasangan Bentrok",
  ];

  const rows = recaps.map((r, idx) => [
    idx + 1,
    r.nim || "-",
    r.name,
    r.totalAssignments,
    r.regularCount,
    r.internationalCount,
    r.regularHonor,
    r.internationalHonor,
    r.totalHonor,
    r.hasConflict ? "BENTROK" : "Aman",
    r.conflictPairsCount,
  ]);

  const lines = [
    headers.map(csvEscape).join(";"),
    ...rows.map((row) => row.map(csvEscape).join(";")),
  ];

  return "\uFEFF" + lines.join("\r\n");
}

export function exportRecapToCsv(
  recaps: SupervisorRecap[],
  fileName = "rekap-pengawas-uas.csv"
) {
  const csv = buildRecapCsvString(recaps);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  triggerBrowserDownload(blob, fileName);
}

export function exportRecapToExcel(
  recaps: SupervisorRecap[],
  fileName = "rekap-pengawas-uas.xlsx"
) {
  const data = recaps.map((r, idx) => ({
    No: idx + 1,
    NIM: r.nim || "-",
    "Nama Pengawas": r.name,
    "Total Penugasan": r.totalAssignments,
    Reguler: r.regularCount,
    "Internasional (INT)": r.internationalCount,
    "Honor Reguler": r.regularHonor,
    "Honor INT": r.internationalHonor,
    "Estimasi Total Honor": r.totalHonor,
    "Status Bentrok": r.hasConflict ? "BENTROK" : "Aman",
    "Pasangan Bentrok": r.conflictPairsCount,
  }));

  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Rekap Pengawas");
  XLSX.writeFile(wb, fileName);
}

export function exportPersonalScheduleToCsv(
  events: CalendarEvent[],
  supervisorName: string
) {
  const headers = [
    "No",
    "Tanggal",
    "Hari",
    "Jam Mulai",
    "Jam Selesai",
    "Tipe",
    "Mata Kuliah / Kegiatan",
    "Kelas",
    "Kategori Kelas",
    "Ruangan / Lokasi",
    "Partner Pengawas",
    "Estimasi Honor (Rp)",
    "Status Bentrok",
  ];

  const sorted = [...events].sort(
    (a, b) =>
      a.dateIso.localeCompare(b.dateIso) || a.startMinutes - b.startMinutes
  );

  const rows = sorted.map((ev, i) => [
    i + 1,
    ev.dateIso,
    formatDateLongId(ev.dateIso),
    ev.startTime,
    ev.endTime,
    ev.kind === "exam" ? "Mengawas UAS" : "Kegiatan Eksternal",
    ev.title,
    ev.className,
    ev.kind === "exam" ? (ev.isInternational ? "INT" : "Reguler") : "-",
    ev.room,
    ev.partners.map((p) => p.name).join(", ") || "-",
    ev.honorAmount,
    ev.hasConflict ? "BENTROK" : "Aman",
  ]);

  const csv =
    "\uFEFF" +
    [
      headers.map(csvEscape).join(";"),
      ...rows.map((r) => r.map(csvEscape).join(";")),
    ].join("\r\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  triggerBrowserDownload(
    blob,
    `jadwal-${sanitizeFileSlug(supervisorName)}.csv`
  );
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function formatIcsDateTimeLocal(dateIso: string, hhmm: string): string {
  const d = dateIso.replace(/-/g, "");
  const t = hhmm.replace(/:/g, "") + "00";
  return `${d}T${t}`;
}

function formatIcsUtcStamp(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

/**
 * Generates standards-compliant RFC 5545 .ics string with Asia/Jakarta timezone (UTC+07:00).
 */
export function buildPersonalIcsString(
  events: CalendarEvent[],
  supervisorName: string
): string {
  const dtstamp = formatIcsUtcStamp();
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Cek Nabrak UAS v2//Athila Ramdani Saputra//ID",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(`Jadwal Pengawas UAS - ${supervisorName}`)}`,
    "X-WR-TIMEZONE:Asia/Jakarta",
    "BEGIN:VTIMEZONE",
    "TZID:Asia/Jakarta",
    "X-LIC-LOCATION:Asia/Jakarta",
    "BEGIN:STANDARD",
    "TZOFFSETFROM:+0700",
    "TZOFFSETTO:+0700",
    "TZNAME:WIB",
    "DTSTART:19700101T000000",
    "END:STANDARD",
    "END:VTIMEZONE",
  ];

  const sorted = [...events].sort(
    (a, b) =>
      a.dateIso.localeCompare(b.dateIso) || a.startMinutes - b.startMinutes
  );

  for (const ev of sorted) {
    const summaryPrefix =
      ev.kind === "exam"
        ? ev.isInternational
          ? "[Ngawas INT] "
          : "[Ngawas] "
        : `[${ev.category || "Eksternal"}] `;
    const summary = `${summaryPrefix}${ev.title}${ev.kind === "exam" && ev.className !== "-" ? ` (${ev.className})` : ""}`;

    const descParts: string[] = [];
    if (ev.kind === "exam") {
      descParts.push(`Pengawas: ${supervisorName}`);
      if (ev.courseCode) descParts.push(`Kode MK: ${ev.courseCode}`);
      descParts.push(`Kelas: ${ev.className} (${ev.isInternational ? "INT" : "Reguler"})`);
      descParts.push(`Ruangan: ${ev.room}`);
      if (ev.examType) descParts.push(`Jenis Ujian: ${ev.examType}`);
      if (ev.partners.length > 0) {
        descParts.push(
          `Partner Pengawas: ${ev.partners.map((p) => p.name).join(", ")}`
        );
      }
      descParts.push(`Estimasi Honor: ${formatRupiah(ev.honorAmount)}`);
      if (ev.hasConflict) {
        descParts.push("PERINGATAN: Jadwal ini terdeteksi BENTROK!");
      }
    } else {
      descParts.push(`Kegiatan Eksternal (${ev.category || "Umum"})`);
      if (ev.notes) descParts.push(`Catatan: ${ev.notes}`);
      if (ev.hasConflict) {
        descParts.push("PERINGATAN: Kegiatan ini BENTROK dengan jadwal lain!");
      }
    }

    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${ev.id.replace(/[^a-zA-Z0-9_-]/g, "")}@ceknabrakuas.local`);
    lines.push(`DTSTAMP:${dtstamp}`);
    lines.push(
      `DTSTART;TZID=Asia/Jakarta:${formatIcsDateTimeLocal(ev.dateIso, ev.startTime)}`
    );
    lines.push(
      `DTEND;TZID=Asia/Jakarta:${formatIcsDateTimeLocal(ev.dateIso, ev.endTime)}`
    );
    lines.push(`SUMMARY:${escapeIcsText(summary)}`);
    lines.push(`LOCATION:${escapeIcsText(ev.room || "-")}`);
    lines.push(`DESCRIPTION:${escapeIcsText(descParts.join("\n"))}`);
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

export function exportPersonalScheduleToIcs(
  events: CalendarEvent[],
  supervisorName: string
) {
  const ics = buildPersonalIcsString(events, supervisorName);
  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  triggerBrowserDownload(
    blob,
    `jadwal-uas-${sanitizeFileSlug(supervisorName)}.ics`
  );
}

interface PngExportOptions {
  supervisorName: string;
  supervisorNim: string | null;
  visibleDates: string[];
  events: CalendarEvent[];
  overallHonor: HonorSummary;
  showPartners: boolean;
  showHonor: boolean;
  scopeLabel: string;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  if (!text) return [];
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.length > 1) {
    const last = lines[maxLines - 1];
    if (ctx.measureText(last).width > maxWidth) {
      let trimmed = last;
      while (trimmed.length > 3 && ctx.measureText(trimmed + "…").width > maxWidth) {
        trimmed = trimmed.slice(0, -1);
      }
      lines[maxLines - 1] = trimmed + "…";
    }
  }
  return lines;
}

/**
 * Deterministic 2x HiDPI HTML5 Canvas PNG exporter.
 * Renders the full selected date range cleanly without scroll clipping,
 * even for 9-14+ day multi-week exam schedules.
 */
export function exportCalendarToPng(options: PngExportOptions): void {
  const {
    supervisorName,
    supervisorNim,
    visibleDates,
    events,
    overallHonor,
    showPartners,
    showHonor,
    scopeLabel,
  } = options;

  if (visibleDates.length === 0) return;

  const { startHour, endHour } = computeDynamicHourBounds(events);
  const totalHours = Math.max(1, endHour - startHour);

  const scale = 2;
  const paddingX = 32;
  const headerHeight = 112;
  const dayHeaderHeight = 56;
  const footerHeight = 40;
  const timeAxisWidth = 70;
  const colWidth = Math.max(168, Math.min(220, Math.floor(1480 / Math.max(1, visibleDates.length))));
  const hourHeight = 64;

  const gridWidth = timeAxisWidth + visibleDates.length * colWidth;
  const gridHeight = totalHours * hourHeight;
  const canvasWidth = gridWidth + paddingX * 2;
  const canvasHeight =
    headerHeight + dayHeaderHeight + gridHeight + footerHeight + 24;

  const canvas = document.createElement("canvas");
  canvas.width = canvasWidth * scale;
  canvas.height = canvasHeight * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.scale(scale, scale);

  // Background
  ctx.fillStyle = "#F8FAFC";
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  // Top Header Card
  ctx.fillStyle = "#0F172A";
  drawRoundedRect(ctx, paddingX, 16, gridWidth, headerHeight - 24, 12);
  ctx.fill();

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 20px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText(
    `Jadwal Pengawas UAS — ${supervisorName}`,
    paddingX + 22,
    46
  );

  ctx.fillStyle = "#94A3B8";
  ctx.font = "500 12px 'Plus Jakarta Sans', system-ui, sans-serif";
  const rangeText = formatDateRangeLabelId(
    visibleDates[0],
    visibleDates[visibleDates.length - 1]
  );
  const subInfo = [
    supervisorNim ? `NIM: ${supervisorNim}` : null,
    `${scopeLabel} (${rangeText})`,
    `${overallHonor.totalAssignments} penugasan (${overallHonor.regularCount} Reguler, ${overallHonor.internationalCount} INT)`,
    `Estimasi Honor Total: ${formatRupiah(overallHonor.totalHonor)}`,
  ]
    .filter(Boolean)
    .join("  •  ");
  ctx.fillText(subInfo, paddingX + 22, 68);

  // Legend badges inside header
  const legendY = 82;
  const legendItems = [
    { label: "Reguler", color: "#2563EB" },
    { label: "Internasional (INT)", color: "#0D9488" },
    { label: "Eksternal", color: "#7C3AED" },
    { label: "Bentrok", color: "#DC2626" },
  ];
  let lx = paddingX + 22;
  ctx.font = "600 11px 'Plus Jakarta Sans', system-ui, sans-serif";
  for (const item of legendItems) {
    ctx.fillStyle = item.color;
    drawRoundedRect(ctx, lx, legendY, 10, 10, 3);
    ctx.fill();
    ctx.fillStyle = "#E2E8F0";
    ctx.fillText(item.label, lx + 16, legendY + 9);
    lx += ctx.measureText(item.label).width + 36;
  }

  // Calendar Frame
  const frameX = paddingX;
  const frameY = headerHeight + 8;
  ctx.fillStyle = "#FFFFFF";
  drawRoundedRect(ctx, frameX, frameY, gridWidth, dayHeaderHeight + gridHeight, 10);
  ctx.fill();
  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 1;
  ctx.stroke();

  // Day Column Headers
  ctx.fillStyle = "#F1F5F9";
  ctx.fillRect(frameX + 1, frameY + 1, gridWidth - 2, dayHeaderHeight - 1);

  ctx.fillStyle = "#475569";
  ctx.font = "600 11px 'JetBrains Mono', monospace";
  ctx.fillText("WIB", frameX + 20, frameY + 33);

  const visibleSet = new Set(visibleDates);
  const eventsByDate = new Map<string, CalendarEvent[]>();
  for (const ev of events) {
    if (!visibleSet.has(ev.dateIso)) continue;
    const arr = eventsByDate.get(ev.dateIso) ?? [];
    arr.push(ev);
    eventsByDate.set(ev.dateIso, arr);
  }

  visibleDates.forEach((dateIso, colIdx) => {
    const colX = frameX + timeAxisWidth + colIdx * colWidth;
    const hdr = formatDateHeaderId(dateIso);
    const dayEvCount = (eventsByDate.get(dateIso) || []).length;

    // Column separator
    ctx.strokeStyle = "#E2E8F0";
    ctx.beginPath();
    ctx.moveTo(colX, frameY);
    ctx.lineTo(colX, frameY + dayHeaderHeight + gridHeight);
    ctx.stroke();

    ctx.fillStyle = "#0F172A";
    ctx.font = "700 13px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText(hdr.dayName, colX + 12, frameY + 23);

    ctx.fillStyle = dayEvCount > 0 ? "#2563EB" : "#94A3B8";
    ctx.font = "600 11px 'JetBrains Mono', monospace";
    ctx.fillText(
      `${hdr.dayNum} ${hdr.monthShort} ${hdr.year}`,
      colX + 12,
      frameY + 41
    );
  });

  // Horizontal hour lines & time labels
  const gridTop = frameY + dayHeaderHeight;
  for (let h = 0; h <= totalHours; h++) {
    const y = gridTop + h * hourHeight;
    ctx.strokeStyle = h === 0 ? "#CBD5E1" : "#E2E8F0";
    ctx.beginPath();
    ctx.moveTo(frameX, y);
    ctx.lineTo(frameX + gridWidth, y);
    ctx.stroke();

    if (h < totalHours) {
      ctx.fillStyle = "#64748B";
      ctx.font = "500 11px 'JetBrains Mono', monospace";
      ctx.fillText(formatMinutesToHHMM((startHour + h) * 60), frameX + 14, y + 14);
    }
  }

  // Draw Events per Day
  visibleDates.forEach((dateIso, colIdx) => {
    const rawDayEvents = eventsByDate.get(dateIso) || [];
    const laidOut = assignOverlapLanes(rawDayEvents);
    const colX = frameX + timeAxisWidth + colIdx * colWidth;

    for (const ev of laidOut) {
      const topOffset = ((ev.startMinutes - startHour * 60) / 60) * hourHeight;
      const heightPx = Math.max(
        32,
        ((ev.endMinutes - ev.startMinutes) / 60) * hourHeight - 4
      );
      const laneW = (colWidth - 8) / ev.laneCount;
      const x = colX + 4 + ev.laneIndex * laneW;
      const w = laneW - 4;
      const y = gridTop + topOffset + 2;

      // Semantic Palette
      let bg = "#EFF6FF";
      let border = "#2563EB";
      let titleColor = "#1E3A8A";
      if (ev.hasConflict) {
        bg = "#FEF2F2";
        border = "#DC2626";
        titleColor = "#991B1B";
      } else if (ev.kind === "external") {
        bg = "#F5F3FF";
        border = "#7C3AED";
        titleColor = "#5B21B6";
      } else if (ev.isInternational) {
        bg = "#F0FDFA";
        border = "#0D9488";
        titleColor = "#115E59";
      }

      ctx.fillStyle = bg;
      drawRoundedRect(ctx, x, y, w, heightPx, 6);
      ctx.fill();

      ctx.strokeStyle = border;
      ctx.lineWidth = ev.hasConflict ? 2 : 1;
      ctx.stroke();

      // Left accent bar
      ctx.fillStyle = border;
      drawRoundedRect(ctx, x, y, 4, heightPx, 2);
      ctx.fill();

      // Text inside card
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 6, y + 3, Math.max(10, w - 10), Math.max(10, heightPx - 6));
      ctx.clip();

      let textY = y + 14;
      const textW = Math.max(24, w - 14);

      // Time + Badges
      ctx.fillStyle = border;
      ctx.font = "700 10px 'JetBrains Mono', monospace";
      const badgeStr = [
        `${ev.startTime}–${ev.endTime}`,
        ev.isInternational ? "INT" : null,
        ev.hasConflict ? "BENTROK" : null,
      ]
        .filter(Boolean)
        .join(" • ");
      ctx.fillText(badgeStr, x + 9, textY);
      textY += 13;

      // Course / Activity title
      ctx.fillStyle = titleColor;
      ctx.font = "700 11px 'Plus Jakarta Sans', system-ui, sans-serif";
      const titleLines = wrapCanvasText(ctx, ev.title, textW, 2);
      for (const line of titleLines) {
        ctx.fillText(line, x + 9, textY);
        textY += 13;
      }

      // Class + Room
      ctx.fillStyle = "#334155";
      ctx.font = "500 10px 'Plus Jakarta Sans', system-ui, sans-serif";
      const meta = `${ev.className} • ${ev.room}`;
      for (const line of wrapCanvasText(ctx, meta, textW, 2)) {
        if (textY < y + heightPx - 4) {
          ctx.fillText(line, x + 9, textY);
          textY += 12;
        }
      }

      // Partners
      if (showPartners && ev.partners.length > 0 && textY < y + heightPx - 4) {
        ctx.fillStyle = "#475569";
        ctx.font = "500 9.5px 'Plus Jakarta Sans', system-ui, sans-serif";
        const pText = `Partner: ${ev.partners.map((p) => p.name).join(", ")}`;
        for (const line of wrapCanvasText(ctx, pText, textW, 1)) {
          ctx.fillText(line, x + 9, textY);
          textY += 12;
        }
      }

      // Honor
      if (showHonor && ev.kind === "exam" && textY < y + heightPx - 2) {
        ctx.fillStyle = "#0F766E";
        ctx.font = "600 9.5px 'JetBrains Mono', monospace";
        ctx.fillText(formatRupiah(ev.honorAmount), x + 9, textY);
      }

      ctx.restore();
    }
  });

  // Footer
  ctx.fillStyle = "#64748B";
  ctx.font = "500 11px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText(
    "Cek Nabrak UAS — Created by Athila Ramdani Saputra  •  Timezone: Asia/Jakarta (WIB)",
    paddingX,
    frameY + dayHeaderHeight + gridHeight + 24
  );

  canvas.toBlob((blob) => {
    if (blob) {
      triggerBrowserDownload(
        blob,
        `kalender-uas-${sanitizeFileSlug(supervisorName)}.png`
      );
    }
  }, "image/png");
}
