import type { CalendarWeek } from "./types";

const MONTH_MAP: Record<string, number> = {
  januari: 1,
  jan: 1,
  january: 1,
  februari: 2,
  feb: 2,
  february: 2,
  pebruari: 2,
  maret: 3,
  mar: 3,
  march: 3,
  april: 4,
  apr: 4,
  mei: 5,
  may: 5,
  juni: 6,
  jun: 6,
  june: 6,
  juli: 7,
  jul: 7,
  july: 7,
  agustus: 8,
  agt: 8,
  agu: 8,
  aug: 8,
  august: 8,
  september: 9,
  sep: 9,
  sept: 9,
  oktober: 10,
  okt: 10,
  oct: 10,
  october: 10,
  november: 11,
  nov: 11,
  nop: 11,
  nopember: 11,
  desember: 12,
  des: 12,
  dec: 12,
  december: 12,
};

const DAY_NAMES_ID = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
];

const DAY_NAMES_SHORT_ID = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

const MONTH_NAMES_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const MONTH_NAMES_SHORT_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function isValidYMD(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

export function toDateIso(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function parseDateIsoToUtc(dateIso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (!isValidYMD(year, month, day)) return null;
  return new Date(Date.UTC(year, month - 1, day));
}

export function addDaysIso(dateIso: string, days: number): string {
  const dt = parseDateIsoToUtc(dateIso);
  if (!dt) return dateIso;
  dt.setUTCDate(dt.getUTCDate() + days);
  return toDateIso(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/**
 * Parse Excel serial number, JS Date, ISO date, DD/MM/YYYY, or Indonesian text date
 * e.g. "Senin, 04 Januari 2027", "4 Jan 2027", 46391, "2027-01-04".
 */
export function parseFlexibleDate(
  value: unknown
): { dateIso: string; raw: string } | null {
  if (value === null || value === undefined) return null;

  // JS Date instance (from SheetJS with cellDates or custom callers)
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const year = value.getUTCFullYear();
    const month = value.getUTCMonth() + 1;
    const day = value.getUTCDate();
    if (isValidYMD(year, month, day)) {
      const iso = toDateIso(year, month, day);
      return { dateIso: iso, raw: formatDateLongId(iso) };
    }
    return null;
  }

  // Excel serial number (e.g., 46391 -> 2027-01-04)
  if (typeof value === "number" && Number.isFinite(value)) {
    if (value >= 25000 && value <= 80000) {
      // Excel epoch: 1899-12-30 accounts for the Lotus 1-2-3 1900 leap year bug
      const utcMs = Date.UTC(1899, 11, 30) + Math.floor(value) * 86400000;
      const dt = new Date(utcMs);
      const iso = toDateIso(
        dt.getUTCFullYear(),
        dt.getUTCMonth() + 1,
        dt.getUTCDate()
      );
      return { dateIso: iso, raw: formatDateLongId(iso) };
    }
    return null;
  }

  const raw = String(value).replace(/\s+/g, " ").trim();
  if (!raw) return null;

  // Numeric string Excel serial
  if (/^\d{5}(\.\d+)?$/.test(raw)) {
    const num = Number(raw);
    return parseFlexibleDate(num);
  }

  // ISO: YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(raw);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const mo = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (isValidYMD(y, mo, d)) {
      return { dateIso: toDateIso(y, mo, d), raw };
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(raw);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const mo = Number(dmyMatch[2]);
    const y = Number(dmyMatch[3]);
    if (isValidYMD(y, mo, d)) {
      return { dateIso: toDateIso(y, mo, d), raw };
    }
  }

  // Indonesian / English text date, with optional leading day name + comma
  // e.g. "Senin, 04 Januari 2027" or "04 Jan 2027"
  const afterComma = raw.includes(",") ? raw.split(",").slice(1).join(",").trim() : raw;
  const cleaned = afterComma.replace(/\./g, "").replace(/\s+/g, " ").trim();

  // Match: [optional day word] <day 1-31> <month word> <year 4 digits>
  const textMatch = /(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/.exec(cleaned);
  if (textMatch) {
    const day = Number(textMatch[1]);
    const monthKey = textMatch[2].toLowerCase();
    const year = Number(textMatch[3]);
    const month = MONTH_MAP[monthKey];
    if (month && isValidYMD(year, month, day)) {
      return { dateIso: toDateIso(year, month, day), raw };
    }
  }

  return null;
}

function parseSingleTimeToken(token: string): number | null {
  const cleaned = token
    .replace(/\b(wib|wita|wit)\b/gi, "")
    .replace(/\s+/g, "")
    .trim();
  if (!cleaned) return null;

  // HH:MM or H:MM or HH.MM or H.MM (optional :SS)
  const colonMatch = /^(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?$/.exec(cleaned);
  if (colonMatch) {
    const h = Number(colonMatch[1]);
    const m = Number(colonMatch[2]);
    if (h >= 0 && h <= 24 && m >= 0 && m < 60 && !(h === 24 && m > 0)) {
      return h * 60 + m;
    }
    return null;
  }

  // HHMM (4 digits)
  const compactMatch = /^(\d{2})(\d{2})$/.exec(cleaned);
  if (compactMatch) {
    const h = Number(compactMatch[1]);
    const m = Number(compactMatch[2]);
    if (h >= 0 && h <= 24 && m >= 0 && m < 60 && !(h === 24 && m > 0)) {
      return h * 60 + m;
    }
  }

  return null;
}

export function formatMinutesToHHMM(minutes: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, Math.round(minutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${pad2(h)}:${pad2(m)}`;
}

export function parseTimeToMinutes(timeStr: string): number | null {
  return parseSingleTimeToken(timeStr);
}

/**
 * Parses time range strings like:
 * - "08.00 - 10.15 WIB"
 * - "20.00 - 22.00 WIB"
 * - "08:00-10:15"
 * - "14.00 s/d 16.15"
 * - "0800 - 1015"
 */
export function parseTimeRange(value: unknown): {
  startTime: string;
  endTime: string;
  startMinutes: number;
  endMinutes: number;
} | null {
  if (value === null || value === undefined) return null;
  const raw = String(value)
    .replace(/\b(wib|wita|wit)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!raw) return null;

  const parts = raw.split(/\s*(?:-|–|—|s\.?\/?d\.?|sampai|to)\s*/i);
  if (parts.length !== 2) return null;

  const startMinutes = parseSingleTimeToken(parts[0]);
  const endMinutes = parseSingleTimeToken(parts[1]);

  if (startMinutes === null || endMinutes === null) return null;
  if (endMinutes <= startMinutes) return null;

  return {
    startTime: formatMinutesToHHMM(startMinutes),
    endTime: formatMinutesToHHMM(endMinutes),
    startMinutes,
    endMinutes,
  };
}

/**
 * Generates every inclusive calendar date between startIso and endIso (YYYY-MM-DD).
 * Safe against timezone / DST drift because it uses UTC midnight arithmetic.
 */
export function generateInclusiveDateRange(
  startIso: string,
  endIso: string
): string[] {
  const start = parseDateIsoToUtc(startIso);
  const end = parseDateIsoToUtc(endIso);
  if (!start || !end || start.getTime() > end.getTime()) return [];

  const result: string[] = [];
  const cur = new Date(start.getTime());
  // Guardrail against accidentally huge ranges (> 366 days)
  let guard = 0;
  while (cur.getTime() <= end.getTime() && guard < 366) {
    result.push(
      toDateIso(cur.getUTCFullYear(), cur.getUTCMonth() + 1, cur.getUTCDate())
    );
    cur.setUTCDate(cur.getUTCDate() + 1);
    guard += 1;
  }
  return result;
}

/**
 * Returns the Monday (ISO week start) for a given YYYY-MM-DD date.
 */
export function getMondayOfWeek(dateIso: string): string {
  const dt = parseDateIsoToUtc(dateIso);
  if (!dt) return dateIso;
  const dow = dt.getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const offsetToMonday = dow === 0 ? -6 : 1 - dow;
  return addDaysIso(dateIso, offsetToMonday);
}

/**
 * Groups an inclusive list of period dates into calendar weeks (Monday–Sunday).
 */
export function generateCalendarWeeks(allPeriodDates: string[]): CalendarWeek[] {
  if (allPeriodDates.length === 0) return [];
  const sorted = [...new Set(allPeriodDates)].sort();
  const weekMap = new Map<string, string[]>();

  for (const d of sorted) {
    const mon = getMondayOfWeek(d);
    const list = weekMap.get(mon);
    if (list) {
      list.push(d);
    } else {
      weekMap.set(mon, [d]);
    }
  }

  const orderedMondays = [...weekMap.keys()].sort();
  return orderedMondays.map((mondayIso, idx) => {
    const dates = weekMap.get(mondayIso)!;
    const sundayIso = addDaysIso(mondayIso, 6);
    return {
      index: idx,
      label: `Minggu ${idx + 1}`,
      startDateIso: dates[0],
      endDateIso: dates[dates.length - 1],
      mondayIso,
      sundayIso,
      dates,
    };
  });
}

export function getDayNameId(dateIso: string): string {
  const dt = parseDateIsoToUtc(dateIso);
  if (!dt) return "";
  return DAY_NAMES_ID[dt.getUTCDay()];
}

export function getDayNameShortId(dateIso: string): string {
  const dt = parseDateIsoToUtc(dateIso);
  if (!dt) return "";
  return DAY_NAMES_SHORT_ID[dt.getUTCDay()];
}

/** e.g. "Senin, 4 Jan" */
export function formatDateHeaderId(dateIso: string): {
  dayName: string;
  dayShort: string;
  dayNum: number;
  monthShort: string;
  year: number;
  fullLabel: string;
} {
  const dt = parseDateIsoToUtc(dateIso);
  if (!dt) {
    return {
      dayName: "",
      dayShort: "",
      dayNum: 0,
      monthShort: "",
      year: 0,
      fullLabel: dateIso,
    };
  }
  const dayName = DAY_NAMES_ID[dt.getUTCDay()];
  const dayShort = DAY_NAMES_SHORT_ID[dt.getUTCDay()];
  const dayNum = dt.getUTCDate();
  const monthShort = MONTH_NAMES_SHORT_ID[dt.getUTCMonth()];
  const year = dt.getUTCFullYear();
  return {
    dayName,
    dayShort,
    dayNum,
    monthShort,
    year,
    fullLabel: `${dayName}, ${dayNum} ${monthShort}`,
  };
}

/** e.g. "Senin, 4 Januari 2027" */
export function formatDateLongId(dateIso: string): string {
  const dt = parseDateIsoToUtc(dateIso);
  if (!dt) return dateIso;
  const dayName = DAY_NAMES_ID[dt.getUTCDay()];
  const dayNum = dt.getUTCDate();
  const monthName = MONTH_NAMES_ID[dt.getUTCMonth()];
  const year = dt.getUTCFullYear();
  return `${dayName}, ${dayNum} ${monthName} ${year}`;
}

/** e.g. "4 Jan – 12 Jan 2027" */
export function formatDateRangeLabelId(
  startIso: string,
  endIso: string
): string {
  const s = formatDateHeaderId(startIso);
  const e = formatDateHeaderId(endIso);
  if (startIso === endIso) {
    return `${s.dayName}, ${s.dayNum} ${s.monthShort} ${s.year}`;
  }
  if (s.year === e.year) {
    return `${s.dayNum} ${s.monthShort} – ${e.dayNum} ${e.monthShort} ${e.year}`;
  }
  return `${s.dayNum} ${s.monthShort} ${s.year} – ${e.dayNum} ${e.monthShort} ${e.year}`;
}

export function formatRupiah(amount: number): string {
  const rounded = Math.round(amount);
  const formatted = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return rounded < 0 ? `-Rp${formatted}` : `Rp${formatted}`;
}
