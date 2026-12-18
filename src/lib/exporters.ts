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

export type ScheduleImageScope =
  | { kind: "all" }
  | { kind: "week"; weekIndex: number }
  | { kind: "current" };

export type ScheduleImageFormat = "png" | "jpeg";
export type ScheduleImageTheme = "light" | "dark";

export interface ScheduleImagePlanInput {
  scope: ScheduleImageScope;
  datasetDates: string[];
  weeks: Array<{
    index: number;
    label: string;
    startDateIso: string;
    endDateIso: string;
    dates: string[];
  }>;
  currentVisibleDates: string[];
  currentScopeLabel: string;
  allEvents: CalendarEvent[];
  activeExamDates: Set<string>;
  onlyActiveDays: boolean;
  includeExternal: boolean;
}

export interface ScheduleImagePlan {
  dates: string[];
  events: CalendarEvent[];
  scopeLabel: string;
  scopeSlug: string;
  examCountInScope: number;
  externalCountInScope: number;
}

/**
 * Pure helper resolving which dates, events, label, and filename slug will be
 * rendered into the saved schedule image based on the user's selected option
 * (Keseluruhan / Mingguan / Tampilan Filter Aktif).
 */
export function resolveScheduleImagePlan(
  input: ScheduleImagePlanInput
): ScheduleImagePlan {
  const {
    scope,
    datasetDates,
    weeks,
    currentVisibleDates,
    currentScopeLabel,
    allEvents,
    activeExamDates,
    onlyActiveDays,
    includeExternal,
  } = input;

  let baseDates: string[] = [];
  let scopeLabel = "Seluruh Periode UAS";
  let scopeSlug = "keseluruhan";

  if (scope.kind === "all") {
    baseDates = [...datasetDates];
    scopeLabel = "Keseluruhan Periode UAS";
    scopeSlug = "keseluruhan";
  } else if (scope.kind === "week") {
    const wk = weeks[scope.weekIndex] ?? weeks[0];
    baseDates = wk ? [...wk.dates] : [];
    scopeLabel = wk ? `Jadwal ${wk.label}` : "Jadwal Mingguan";
    scopeSlug = wk ? sanitizeFileSlug(wk.label) : "mingguan";
  } else {
    baseDates = [...currentVisibleDates];
    scopeLabel = currentScopeLabel || "Tampilan Saat Ini";
    scopeSlug = sanitizeFileSlug(currentScopeLabel || "tampilan-aktif");
  }

  const dates = onlyActiveDays
    ? baseDates.filter((d) => activeExamDates.has(d))
    : baseDates;

  const dateSet = new Set(dates);
  const events = allEvents.filter((ev) => {
    if (!dateSet.has(ev.dateIso)) return false;
    if (!includeExternal && ev.kind === "external") return false;
    return true;
  });

  const examCountInScope = events.filter((e) => e.kind === "exam").length;
  const externalCountInScope = events.filter((e) => e.kind === "external").length;

  return {
    dates,
    events,
    scopeLabel,
    scopeSlug,
    examCountInScope,
    externalCountInScope,
  };
}

export function buildScheduleImageFilename(
  supervisorName: string,
  scopeSlug: string,
  format: ScheduleImageFormat = "png"
): string {
  const ext = format === "jpeg" ? "jpg" : "png";
  return `jadwal-uas-${sanitizeFileSlug(supervisorName)}-${sanitizeFileSlug(scopeSlug)}.${ext}`;
}

export interface PngExportOptions {
  supervisorName: string;
  supervisorNim: string | null;
  visibleDates: string[];
  events: CalendarEvent[];
  overallHonor: HonorSummary;
  showPartners: boolean;
  showHonor: boolean;
  scopeLabel: string;
  scopeSlug?: string;
  format?: ScheduleImageFormat;
  theme?: ScheduleImageTheme;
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
 * Deterministic 2x HiDPI HTML5 Canvas schedule renderer.
 * Supports both Light & Dark themes and any date range (weekly, custom, or full multi-week)
 * without scroll clipping.
 */
export function renderCalendarToCanvas(
  options: PngExportOptions
): HTMLCanvasElement | null {
  const {
    supervisorName,
    supervisorNim,
    visibleDates,
    events,
    overallHonor,
    showPartners,
    showHonor,
    scopeLabel,
    theme = "light",
  } = options;

  if (visibleDates.length === 0) return null;

  const isDark = theme === "dark";
  const palette = isDark
    ? {
        canvasBg: "#080D1A",
        headerBg: "#0F1B33",
        headerBorder: "#1E335A",
        frameBg: "#10182B",
        frameBorder: "#1F2E4D",
        dayHeaderBg: "#13203A",
        gridLine: "#1C2A45",
        gridLineStrong: "#283B5E",
        dayName: "#F8FAFC",
        dateActive: "#60A5FA",
        dateEmpty: "#64748B",
        timeText: "#94A3B8",
        emptyColBg: "#0C1324",
        metaText: "#CBD5E1",
        partnerText: "#94A3B8",
        honorText: "#34D399",
        footerText: "#94A3B8",
      }
    : {
        canvasBg: "#F8FAFC",
        headerBg: "#0F172A",
        headerBorder: "#0F172A",
        frameBg: "#FFFFFF",
        frameBorder: "#CBD5E1",
        dayHeaderBg: "#F1F5F9",
        gridLine: "#E2E8F0",
        gridLineStrong: "#CBD5E1",
        dayName: "#0F172A",
        dateActive: "#2563EB",
        dateEmpty: "#94A3B8",
        timeText: "#64748B",
        emptyColBg: "#F8FAFC",
        metaText: "#334155",
        partnerText: "#475569",
        honorText: "#0F766E",
        footerText: "#64748B",
      };

  const visibleSet = new Set(visibleDates);
  const scopedEvents = events.filter((ev) => visibleSet.has(ev.dateIso));

  const { startHour, endHour } = computeDynamicHourBounds(scopedEvents);
  const totalHours = Math.max(1, endHour - startHour);

  const scale = 2;
  const paddingX = 32;
  const headerHeight = 116;
  const dayHeaderHeight = 58;
  const footerHeight = 42;
  const timeAxisWidth = 72;
  const colWidth = Math.max(
    174,
    Math.min(230, Math.floor(1480 / Math.max(1, visibleDates.length)))
  );
  const hourHeight = 66;

  const gridWidth = timeAxisWidth + visibleDates.length * colWidth;
  const gridHeight = totalHours * hourHeight;
  const canvasWidth = gridWidth + paddingX * 2;
  const canvasHeight =
    headerHeight + dayHeaderHeight + gridHeight + footerHeight + 24;

  const canvas = document.createElement("canvas");
  canvas.width = canvasWidth * scale;
  canvas.height = canvasHeight * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.scale(scale, scale);

  // Background
  ctx.fillStyle = palette.canvasBg;
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  // Top Header Card
  ctx.fillStyle = palette.headerBg;
  drawRoundedRect(ctx, paddingX, 16, gridWidth, headerHeight - 24, 12);
  ctx.fill();
  ctx.strokeStyle = palette.headerBorder;
  ctx.lineWidth = 1;
  ctx.stroke();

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
  const scopedExamCount = scopedEvents.filter((e) => e.kind === "exam").length;
  const subInfo = [
    supervisorNim ? `NIM: ${supervisorNim}` : null,
    `${scopeLabel} (${rangeText})`,
    `${scopedExamCount} jadwal ditampilkan`,
    `Total UAS: ${overallHonor.totalAssignments} (${overallHonor.regularCount} Reg, ${overallHonor.internationalCount} INT) • ${formatRupiah(overallHonor.totalHonor)}`,
  ]
    .filter(Boolean)
    .join("  •  ");
  ctx.fillText(subInfo, paddingX + 22, 69);

  // Legend badges inside header
  const legendY = 84;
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
  ctx.fillStyle = palette.frameBg;
  drawRoundedRect(ctx, frameX, frameY, gridWidth, dayHeaderHeight + gridHeight, 10);
  ctx.fill();
  ctx.strokeStyle = palette.frameBorder;
  ctx.lineWidth = 1;
  ctx.stroke();

  // Day Column Headers
  ctx.fillStyle = palette.dayHeaderBg;
  ctx.fillRect(frameX + 1, frameY + 1, gridWidth - 2, dayHeaderHeight - 1);

  ctx.fillStyle = palette.timeText;
  ctx.font = "700 11px 'JetBrains Mono', monospace";
  ctx.fillText("WIB", frameX + 22, frameY + 34);

  const eventsByDate = new Map<string, CalendarEvent[]>();
  for (const ev of scopedEvents) {
    const arr = eventsByDate.get(ev.dateIso) ?? [];
    arr.push(ev);
    eventsByDate.set(ev.dateIso, arr);
  }

  const gridTop = frameY + dayHeaderHeight;

  visibleDates.forEach((dateIso, colIdx) => {
    const colX = frameX + timeAxisWidth + colIdx * colWidth;
    const hdr = formatDateHeaderId(dateIso);
    const dayEvCount = (eventsByDate.get(dateIso) || []).length;

    // Subtle empty column tint
    if (dayEvCount === 0) {
      ctx.fillStyle = palette.emptyColBg;
      ctx.fillRect(colX + 1, gridTop, colWidth - 1, gridHeight);
    }

    // Column separator
    ctx.strokeStyle = palette.gridLine;
    ctx.beginPath();
    ctx.moveTo(colX, frameY);
    ctx.lineTo(colX, frameY + dayHeaderHeight + gridHeight);
    ctx.stroke();

    ctx.fillStyle = palette.dayName;
    ctx.font = "700 13px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText(hdr.dayName, colX + 12, frameY + 24);

    ctx.fillStyle = dayEvCount > 0 ? palette.dateActive : palette.dateEmpty;
    ctx.font = "600 11px 'JetBrains Mono', monospace";
    ctx.fillText(
      `${hdr.dayNum} ${hdr.monthShort} ${hdr.year}`,
      colX + 12,
      frameY + 42
    );
  });

  // Horizontal hour lines & time labels
  for (let h = 0; h <= totalHours; h++) {
    const y = gridTop + h * hourHeight;
    ctx.strokeStyle = h === 0 ? palette.gridLineStrong : palette.gridLine;
    ctx.beginPath();
    ctx.moveTo(frameX, y);
    ctx.lineTo(frameX + gridWidth, y);
    ctx.stroke();

    if (h < totalHours) {
      ctx.fillStyle = palette.timeText;
      ctx.font = "500 11px 'JetBrains Mono', monospace";
      ctx.fillText(formatMinutesToHHMM((startHour + h) * 60), frameX + 14, y + 15);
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
        34,
        ((ev.endMinutes - ev.startMinutes) / 60) * hourHeight - 4
      );
      const laneW = (colWidth - 8) / ev.laneCount;
      const x = colX + 4 + ev.laneIndex * laneW;
      const w = laneW - 4;
      const y = gridTop + topOffset + 2;

      // Semantic Palette (Light & Dark aware)
      let bg = isDark ? "#172A54" : "#EFF6FF";
      let border = isDark ? "#3B82F6" : "#2563EB";
      let titleColor = isDark ? "#EFF6FF" : "#1E3A8A";
      if (ev.hasConflict) {
        bg = isDark ? "#4C141A" : "#FEF2F2";
        border = isDark ? "#EF4444" : "#DC2626";
        titleColor = isDark ? "#FEE2E2" : "#991B1B";
      } else if (ev.kind === "external") {
        bg = isDark ? "#2E1A59" : "#F5F3FF";
        border = isDark ? "#A78BFA" : "#7C3AED";
        titleColor = isDark ? "#EDE9FE" : "#5B21B6";
      } else if (ev.isInternational) {
        bg = isDark ? "#123C3B" : "#F0FDFA";
        border = isDark ? "#2DD4BF" : "#0D9488";
        titleColor = isDark ? "#CCFBF1" : "#115E59";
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
        ev.kind === "external" ? "EXT" : null,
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
      ctx.fillStyle = palette.metaText;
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
        ctx.fillStyle = palette.partnerText;
        ctx.font = "500 9.5px 'Plus Jakarta Sans', system-ui, sans-serif";
        const pText = `Partner: ${ev.partners.map((p) => p.name).join(", ")}`;
        for (const line of wrapCanvasText(ctx, pText, textW, 1)) {
          ctx.fillText(line, x + 9, textY);
          textY += 12;
        }
      }

      // Honor
      if (showHonor && ev.kind === "exam" && textY < y + heightPx - 2) {
        ctx.fillStyle = palette.honorText;
        ctx.font = "600 9.5px 'JetBrains Mono', monospace";
        ctx.fillText(formatRupiah(ev.honorAmount), x + 9, textY);
      }

      ctx.restore();
    }
  });

  // Footer
  ctx.fillStyle = palette.footerText;
  ctx.font = "500 11px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText(
    "Cek Nabrak UAS — Created by Athila Ramdani Saputra  •  Timezone: Asia/Jakarta (WIB)",
    paddingX,
    frameY + dayHeaderHeight + gridHeight + 25
  );

  return canvas;
}

export function exportCalendarToImage(options: PngExportOptions): boolean {
  const canvas = renderCalendarToCanvas(options);
  if (!canvas) return false;
  const format = options.format ?? "png";
  const mime = format === "jpeg" ? "image/jpeg" : "image/png";
  const quality = format === "jpeg" ? 0.94 : undefined;
  const filename = buildScheduleImageFilename(
    options.supervisorName,
    options.scopeSlug || options.scopeLabel,
    format
  );

  canvas.toBlob(
    (blob) => {
      if (blob) {
        triggerBrowserDownload(blob, filename);
      }
    },
    mime,
    quality
  );
  return true;
}

export async function copyCalendarImageToClipboard(
  options: PngExportOptions
): Promise<boolean> {
  if (
    typeof navigator === "undefined" ||
    !navigator.clipboard ||
    typeof ClipboardItem === "undefined"
  ) {
    return false;
  }
  const canvas = renderCalendarToCanvas({ ...options, format: "png" });
  if (!canvas) return false;

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), "image/png")
  );
  if (!blob) return false;

  await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
  return true;
}

export function exportCalendarToPng(options: PngExportOptions): void {
  exportCalendarToImage({ ...options, format: "png" });
}
