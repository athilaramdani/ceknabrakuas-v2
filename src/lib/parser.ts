import Papa from "papaparse";
import * as XLSX from "xlsx";
import { parseFlexibleDate, parseTimeRange } from "./date-utils";
import type {
  ExamSession,
  ParseDiagnostics,
  ParsedDataset,
  SupervisorDirectoryEntry,
  SupervisorRef,
} from "./types";

const INVALID_CELL_TOKENS = new Set([
  "",
  "-",
  "--",
  "n/a",
  "#n/a",
  "#ref!",
  "#value!",
  "#name?",
  "#div/0!",
  "null",
  "none",
  "undefined",
]);

const SENSITIVE_HEADER_PATTERNS = [
  /nomor\s*hp/i,
  /no\.?\s*hp/i,
  /\bhp\b/i,
  /whatsapp/i,
  /\bwa\b/i,
  /telepon/i,
  /phone/i,
  /bank/i,
  /norek/i,
  /no\.?\s*rek/i,
  /rekening/i,
  /atas\s*nama/i,
];

export function isSensitiveColumnHeader(header: string): boolean {
  const h = header.trim();
  if (!h) return false;
  return SENSITIVE_HEADER_PATTERNS.some((re) => re.test(h));
}

export function isInternationalClass(className: string): boolean {
  return /\bint\b|int/i.test(className);
}

export function normalizeText(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeNim(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  let str = String(value).trim();
  if (!str) return null;
  // Strip Excel float formatting like "1301220001.0"
  if (/^\d+\.0+$/.test(str)) {
    str = str.replace(/\.0+$/, "");
  }
  // Remove spaces/dashes inside NIM
  str = str.replace(/\s+/g, "");
  if (INVALID_CELL_TOKENS.has(str.toLowerCase())) return null;
  // NIM must be at least 4 characters (digits/alphanumeric)
  if (str.length < 4) return null;
  return str;
}

export function normalizeSupervisorName(value: unknown): string | null {
  const str = normalizeText(value);
  if (!str) return null;
  if (INVALID_CELL_TOKENS.has(str.toLowerCase())) return null;
  if (str.length < 2) return null;
  return str;
}

export function canonicalNameKey(name: string): string {
  return name.toLowerCase().replace(/\s+/g, " ").trim();
}

function normalizeHeaderKey(header: unknown): string {
  return normalizeText(header).toLowerCase();
}

function parseOptionalInt(value: unknown): number | null {
  const s = normalizeText(value);
  if (!s) return null;
  const n = Number(s.replace(/[^\d.-]/g, ""));
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.round(n));
}

interface ColumnMap {
  sequenceNo: number;
  date: number;
  time: number;
  room: number;
  courseCode: number;
  courseName: number;
  className: number;
  lecturerCode: number;
  coordinatorCode: number;
  classStudentCount: number;
  roomStudentCount: number;
  requiredSupervisors: number;
  examType: number;
  supervisorSlots: Array<{
    slot: number;
    nimCol: number;
    nameCol: number;
  }>;
  skippedSensitiveColumns: string[];
}

function scoreHeaderRow(row: unknown[]): number {
  const keys = row.map(normalizeHeaderKey).filter(Boolean);
  if (keys.length < 3) return 0;

  let score = 0;
  const hasDate = keys.some((k) => k === "tanggal" || k === "tgl" || k === "date");
  const hasTime = keys.some(
    (k) => k === "jam" || k === "pukul" || k === "waktu" || k === "shift" || k === "time"
  );
  const hasRoom = keys.some(
    (k) => k === "ruangan" || k === "ruang" || k === "room"
  );
  const hasCourse = keys.some(
    (k) =>
      k === "nama mk" ||
      k === "mata kuliah" ||
      k === "subjectname" ||
      k === "subject" ||
      k === "kode mk"
  );
  const hasClass = keys.some((k) => k === "kelas" || k === "class");
  const hasSupervisor = keys.some(
    (k) =>
      k.includes("nama lengkap (pengawas") ||
      k.includes("nama pengawas") ||
      k.includes("nim (pengawas") ||
      /^pengawas\s*\d*$/.test(k)
  );

  if (hasDate) score += 3;
  if (hasTime) score += 3;
  if (hasRoom) score += 2;
  if (hasCourse) score += 2;
  if (hasClass) score += 2;
  if (hasSupervisor) score += 4;

  // Require at least date + time + one other core field
  if (hasDate && hasTime && (hasSupervisor || hasRoom || hasCourse)) {
    return score;
  }
  return 0;
}

export function detectHeaderRow(rows: unknown[][]): number {
  const limit = Math.min(rows.length, 60);
  let bestIdx = -1;
  let bestScore = 0;

  for (let i = 0; i < limit; i++) {
    const score = scoreHeaderRow(rows[i] || []);
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
      if (score >= 14) break;
    }
  }
  return bestIdx;
}

function mapColumns(headerRow: unknown[]): ColumnMap {
  const headers = headerRow.map((cell) => normalizeText(cell));
  const lower = headers.map((h) => h.toLowerCase());

  const findExact = (candidates: string[]): number => {
    for (const c of candidates) {
      const idx = lower.findIndex((h) => h === c);
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const findIncludes = (candidates: string[]): number => {
    for (const c of candidates) {
      const idx = lower.findIndex((h) => h.includes(c));
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const skippedSensitiveColumns: string[] = [];
  for (const h of headers) {
    if (h && isSensitiveColumnHeader(h)) {
      skippedSensitiveColumns.push(h);
    }
  }

  // Detect supervisor slots (1, 2, 3, ...)
  const slotMap = new Map<number, { nimCol: number; nameCol: number }>();

  const ensureSlot = (slot: number) => {
    if (!slotMap.has(slot)) {
      slotMap.set(slot, { nimCol: -1, nameCol: -1 });
    }
    return slotMap.get(slot)!;
  };

  let implicitSlotCounter = 1;

  lower.forEach((h, idx) => {
    if (!h || isSensitiveColumnHeader(h)) return;

    // Pattern: "nim (pengawas 1)" or "nim pengawas 1"
    const nimMatch = /nim.*pengawas\s*(\d+)|pengawas\s*(\d+).*nim/i.exec(h);
    if (nimMatch) {
      const slot = Number(nimMatch[1] || nimMatch[2]);
      ensureSlot(slot).nimCol = idx;
      return;
    }

    // Pattern: "nama lengkap (pengawas 1)" or "nama pengawas 1"
    const nameMatch =
      /(?:nama\s*lengkap|nama).*pengawas\s*(\d+)|pengawas\s*(\d+).*(?:nama)/i.exec(h);
    if (nameMatch) {
      const slot = Number(nameMatch[1] || nameMatch[2]);
      ensureSlot(slot).nameCol = idx;
      return;
    }

    // Fallback: "nama pengawas" without explicit number
    if (h === "nama pengawas" || h === "nama lengkap (pengawas)" || h === "pengawas") {
      const slot = implicitSlotCounter++;
      ensureSlot(slot).nameCol = idx;
    }
  });

  const supervisorSlots = [...slotMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([slot, cols]) => ({ slot, ...cols }));

  return {
    sequenceNo: findExact(["#", "no", "no.", "nomor"]),
    date: findExact(["tanggal", "tgl", "date"]),
    time: findExact(["jam", "pukul", "waktu", "shift", "time"]),
    room: findExact(["ruangan", "ruang", "room"]),
    courseCode: findExact(["kode mk", "kodemk", "course code", "subject code"]),
    courseName:
      findExact(["nama mk", "mata kuliah", "subjectname", "subject", "matakuliah"]) !== -1
        ? findExact(["nama mk", "mata kuliah", "subjectname", "subject", "matakuliah"])
        : findIncludes(["nama mk", "mata kuliah"]),
    className: findExact(["kelas", "class"]),
    lecturerCode: findExact(["kode dosen", "dosen", "lecturer"]),
    coordinatorCode: findExact(["kode koordinator", "koordinator"]),
    classStudentCount: findIncludes(["jumlah mahasiswa per kelas", "jml mhs per kelas"]),
    roomStudentCount: findIncludes(["jumlah mahasiswa per ruangan", "jml mhs per ruangan"]),
    requiredSupervisors: findIncludes(["jumlah pengawas", "jml pengawas"]),
    examType: findExact(["jenis ujian", "tipe ujian", "exam type"]),
    supervisorSlots,
    skippedSensitiveColumns,
  };
}

interface PengawasSheetEntry {
  nim: string | null;
  name: string;
}

/**
 * Extracts ONLY non-sensitive identity reference (NIM + Nama Lengkap) from optional PENGAWAS sheet.
 * Phone numbers, bank accounts, and TOTAL JADWAL are strictly ignored.
 */
function parsePengawasReferenceSheet(
  rows: unknown[][]
): Map<string, PengawasSheetEntry> {
  const byNim = new Map<string, PengawasSheetEntry>();
  const limit = Math.min(rows.length, 20);
  let headerIdx = -1;
  let nimCol = -1;
  let nameCol = -1;

  for (let i = 0; i < limit; i++) {
    const row = rows[i] || [];
    const lower = row.map(normalizeHeaderKey);
    const nIdx = lower.findIndex((h) => h === "nim");
    const nmIdx = lower.findIndex(
      (h) => h === "nama lengkap" || h === "nama pengawas" || h === "nama"
    );
    if (nIdx !== -1 && nmIdx !== -1) {
      headerIdx = i;
      nimCol = nIdx;
      nameCol = nmIdx;
      break;
    }
  }

  if (headerIdx === -1) return byNim;

  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const nim = normalizeNim(row[nimCol]);
    const name = normalizeSupervisorName(row[nameCol]);
    if (nim && name) {
      byNim.set(nim, { nim, name });
    }
  }

  return byNim;
}

function buildDatasetFromMatrix(params: {
  rows: unknown[][];
  hiddenRowIndices: Set<number>; // 0-based row indices in `rows`
  fileName: string;
  fileType: "csv" | "xlsx" | "xls" | "demo";
  sourceSheet: string | null;
  hasPengawasSheet: boolean;
  pengawasByNim: Map<string, PengawasSheetEntry>;
  detectedDelimiter: string | null;
}): ParsedDataset {
  const {
    rows,
    hiddenRowIndices,
    fileName,
    fileType,
    sourceSheet,
    hasPengawasSheet,
    pengawasByNim,
    detectedDelimiter,
  } = params;

  const headerIdx = detectHeaderRow(rows);
  if (headerIdx === -1) {
    throw new Error(
      "Header tabel jadwal tidak ditemukan secara otomatis. Pastikan file memiliki kolom seperti Tanggal, Jam, Ruangan, Nama MK, Kelas, dan kolom Pengawas."
    );
  }

  const colMap = mapColumns(rows[headerIdx]);
  if (colMap.date === -1 || colMap.time === -1) {
    throw new Error(
      "Kolom wajib 'Tanggal' atau 'Jam' tidak ditemukan pada header tabel."
    );
  }

  const warnings: string[] = [];
  if (colMap.supervisorSlots.length === 0) {
    warnings.push(
      "Tidak ada kolom pengawas (NIM/Nama Pengawas) yang terdeteksi; sesi ujian tetap dimuat tanpa penugasan."
    );
  }

  const sessions: ExamSession[] = [];
  const directoryMap = new Map<string, SupervisorDirectoryEntry>();
  const seenExactSignatures = new Map<string, string>(); // signature -> first sessionId

  let emptyRowsCount = 0;
  let invalidRowsCount = 0;
  let hiddenRowsCount = 0;
  let exactDuplicateRowsCount = 0;

  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const isHiddenRow = hiddenRowIndices.has(r);

    // Check if row is functionally empty (or only has sequence number '#')
    const dateCell = row[colMap.date];
    const timeCell = row[colMap.time];
    const roomCell = colMap.room !== -1 ? row[colMap.room] : "";
    const courseCell = colMap.courseName !== -1 ? row[colMap.courseName] : "";
    const classCell = colMap.className !== -1 ? row[colMap.className] : "";

    const hasCoreContent =
      normalizeText(dateCell) !== "" ||
      normalizeText(timeCell) !== "" ||
      normalizeText(courseCell) !== "" ||
      normalizeText(roomCell) !== "";

    if (!hasCoreContent) {
      emptyRowsCount += 1;
      continue;
    }

    const parsedDate = parseFlexibleDate(dateCell);
    const parsedTime = parseTimeRange(timeCell);

    if (!parsedDate || !parsedTime) {
      invalidRowsCount += 1;
      continue;
    }

    if (isHiddenRow) {
      hiddenRowsCount += 1;
    }

    const sequenceNo =
      colMap.sequenceNo !== -1 ? normalizeText(row[colMap.sequenceNo]) || null : null;
    const room = colMap.room !== -1 ? normalizeText(roomCell) || "-" : "-";
    const courseCode =
      colMap.courseCode !== -1 ? normalizeText(row[colMap.courseCode]) : "";
    const courseName =
      colMap.courseName !== -1 ? normalizeText(courseCell) || "Ujian" : "Ujian";
    const className =
      colMap.className !== -1 ? normalizeText(classCell) || "-" : "-";
    const lecturerCode =
      colMap.lecturerCode !== -1 ? normalizeText(row[colMap.lecturerCode]) : "";
    const coordinatorCode =
      colMap.coordinatorCode !== -1
        ? normalizeText(row[colMap.coordinatorCode])
        : "";
    const classStudentCount =
      colMap.classStudentCount !== -1
        ? parseOptionalInt(row[colMap.classStudentCount])
        : null;
    const roomStudentCount =
      colMap.roomStudentCount !== -1
        ? parseOptionalInt(row[colMap.roomStudentCount])
        : null;
    const requiredSupervisors =
      colMap.requiredSupervisors !== -1
        ? parseOptionalInt(row[colMap.requiredSupervisors]) ?? 0
        : 0;
    const examType =
      colMap.examType !== -1 ? normalizeText(row[colMap.examType]) : "";

    // Extract supervisors across detected slots (dedup within the same row by id)
    const supervisors: SupervisorRef[] = [];
    const rowSeenIds = new Set<string>();

    for (const slotDef of colMap.supervisorSlots) {
      const rawNim = slotDef.nimCol !== -1 ? normalizeNim(row[slotDef.nimCol]) : null;
      const rawName =
        slotDef.nameCol !== -1
          ? normalizeSupervisorName(row[slotDef.nameCol])
          : null;

      if (!rawNim && !rawName) continue;

      // Enrich name from PENGAWAS sheet if NIM matches
      const refEntry = rawNim ? pengawasByNim.get(rawNim) : undefined;
      const resolvedName = refEntry?.name || rawName || `Pengawas (${rawNim})`;
      const normName = canonicalNameKey(resolvedName);
      const id = rawNim ? `nim:${rawNim}` : `name:${normName}`;

      if (rowSeenIds.has(id)) continue;
      rowSeenIds.add(id);

      supervisors.push({
        id,
        nim: rawNim,
        name: resolvedName,
        normalizedName: normName,
        slot: slotDef.slot,
      });

      if (!directoryMap.has(id)) {
        directoryMap.set(id, {
          id,
          nim: rawNim,
          name: resolvedName,
          normalizedName: normName,
          fromPengawasSheet: Boolean(refEntry),
        });
      }
    }

    const sessionId = `row-${r + 1}`;

    // Exact duplicate detection:
    // Preserves parallel exams (different rooms) and only flags identical rows
    // (same date, same time, same room, same course, same class, same supervisor set).
    const supSig = supervisors
      .map((s) => s.id)
      .sort()
      .join(",");
    const exactSig = [
      parsedDate.dateIso,
      parsedTime.startMinutes,
      parsedTime.endMinutes,
      room.toLowerCase(),
      courseName.toLowerCase(),
      className.toLowerCase(),
      supSig,
    ].join("|");

    let isExactDuplicate = false;
    let duplicateOfId: string | null = null;
    if (!isHiddenRow) {
      const existingId = seenExactSignatures.get(exactSig);
      if (existingId) {
        isExactDuplicate = true;
        duplicateOfId = existingId;
        exactDuplicateRowsCount += 1;
      } else {
        seenExactSignatures.set(exactSig, sessionId);
      }
    }

    sessions.push({
      id: sessionId,
      rowNumber: r + 1,
      sequenceNo,
      dateIso: parsedDate.dateIso,
      dateRaw: parsedDate.raw,
      startTime: parsedTime.startTime,
      endTime: parsedTime.endTime,
      startMinutes: parsedTime.startMinutes,
      endMinutes: parsedTime.endMinutes,
      room,
      courseCode,
      courseName,
      className,
      isInternational: isInternationalClass(className),
      lecturerCode,
      coordinatorCode,
      classStudentCount,
      roomStudentCount,
      requiredSupervisors,
      examType,
      supervisors,
      isHiddenRow,
      isExactDuplicate,
      duplicateOfId,
    });
  }

  if (sessions.length === 0) {
    throw new Error(
      "Header tabel ditemukan, tetapi tidak ada baris jadwal ujian valid yang dapat diproses."
    );
  }

  const directory = [...directoryMap.values()].sort((a, b) =>
    a.name.localeCompare(b.name, "id")
  );

  const diagnostics: ParseDiagnostics = {
    totalRawRows: Math.max(0, rows.length - (headerIdx + 1)),
    validExamRows: sessions.length,
    hiddenRowsCount,
    exactDuplicateRowsCount,
    invalidRowsCount,
    emptyRowsCount,
    skippedSensitiveColumns: [...new Set(colMap.skippedSensitiveColumns)],
    detectedDelimiter,
    warnings,
  };

  return {
    fileName,
    fileType,
    sourceSheet,
    hasPengawasSheet,
    headerRowIndex: headerIdx + 1,
    parsedAtIso: new Date().toISOString(),
    sessions,
    directory,
    diagnostics,
  };
}

function detectCsvDelimiter(content: string): string {
  const sampleLines = content.split(/\r?\n/).slice(0, 35);
  let semiScore = 0;
  let commaScore = 0;
  for (const line of sampleLines) {
    if (!line.trim()) continue;
    const semis = (line.match(/;/g) || []).length;
    const commas = (line.match(/,/g) || []).length;
    if (semis >= 5) semiScore += semis;
    if (commas >= 5) commaScore += commas;
  }
  return semiScore >= commaScore ? ";" : ",";
}

/**
 * Parses CSV text (handles UTF-8 BOM, semicolon & comma delimiters, quoted & multiline fields).
 */
export function parseCsvContent(
  csvText: string,
  fileName = "jadwal.csv"
): ParsedDataset {
  // Strip UTF-8 BOM if present
  const cleanText = csvText.replace(/^\uFEFF/, "");
  if (!cleanText.trim()) {
    throw new Error("File CSV kosong.");
  }

  const delimiter = detectCsvDelimiter(cleanText);
  const parsed = Papa.parse<string[]>(cleanText, {
    delimiter,
    skipEmptyLines: false,
    quoteChar: '"',
    escapeChar: '"',
  });

  if (!parsed.data || parsed.data.length === 0) {
    throw new Error("File CSV tidak memiliki baris data yang dapat dibaca.");
  }

  return buildDatasetFromMatrix({
    rows: parsed.data,
    hiddenRowIndices: new Set<number>(),
    fileName,
    fileType: "csv",
    sourceSheet: null,
    hasPengawasSheet: false,
    pengawasByNim: new Map(),
    detectedDelimiter: delimiter,
  });
}

/**
 * Parses Excel workbook (.xlsx or .xls) completely client-side.
 * Prioritizes sheet `Jadwal` (case-insensitive) and uses `PENGAWAS` only for NIM->Name matching.
 * Preserves Excel hidden-row metadata (`ws['!rows']`).
 */
export function parseExcelBuffer(
  buffer: ArrayBuffer | Uint8Array,
  fileName = "jadwal.xlsx"
): ParsedDataset {
  const workbook = XLSX.read(buffer, {
    type: "array",
    cellDates: false,
    cellNF: false,
    cellText: false,
    cellStyles: true,
  });

  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error("File Excel tidak memiliki sheet yang dapat dibaca.");
  }

  // Case-insensitive lookup for PENGAWAS reference sheet
  const pengawasSheetName = workbook.SheetNames.find(
    (n) => n.trim().toLowerCase() === "pengawas"
  );
  let pengawasByNim = new Map<string, PengawasSheetEntry>();
  if (pengawasSheetName) {
    const pWs = workbook.Sheets[pengawasSheetName];
    const pRows = XLSX.utils.sheet_to_json<unknown[]>(pWs, {
      header: 1,
      defval: "",
      raw: true,
    });
    pengawasByNim = parsePengawasReferenceSheet(pRows);
  }

  // Case-insensitive priority lookup for Jadwal sheet
  const exactJadwal = workbook.SheetNames.find(
    (n) => n.trim().toLowerCase() === "jadwal"
  );
  const partialJadwal = workbook.SheetNames.find((n) =>
    n.trim().toLowerCase().includes("jadwal")
  );

  const candidateOrder = [
    exactJadwal,
    partialJadwal,
    ...workbook.SheetNames.filter(
      (n) => n !== exactJadwal && n !== partialJadwal && n !== pengawasSheetName
    ),
  ].filter((n): n is string => Boolean(n));

  let chosenSheetName: string | null = null;
  let chosenRows: unknown[][] | null = null;
  let chosenHidden = new Set<number>();

  for (const sheetName of candidateOrder) {
    const ws = workbook.Sheets[sheetName];
    if (!ws) continue;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: "",
      raw: true,
    });
    if (detectHeaderRow(rows) !== -1) {
      chosenSheetName = sheetName;
      chosenRows = rows;
      const rowMeta = ws["!rows"] || [];
      const range = ws["!ref"] ? XLSX.utils.decode_range(ws["!ref"]) : null;
      const startRow = range ? range.s.r : 0;
      const hidden = new Set<number>();
      for (let i = 0; i < rowMeta.length; i++) {
        if (rowMeta[i]?.hidden) {
          hidden.add(i - startRow);
        }
      }
      chosenHidden = hidden;
      break;
    }
  }

  if (!chosenSheetName || !chosenRows) {
    throw new Error(
      `Tidak ditemukan sheet jadwal yang valid pada file Excel (sheet tersedia: ${workbook.SheetNames.join(", ")}).`
    );
  }

  const ext = fileName.toLowerCase().endsWith(".xls") ? "xls" : "xlsx";

  return buildDatasetFromMatrix({
    rows: chosenRows,
    hiddenRowIndices: chosenHidden,
    fileName,
    fileType: ext,
    sourceSheet: chosenSheetName,
    hasPengawasSheet: Boolean(pengawasSheetName),
    pengawasByNim,
    detectedDelimiter: null,
  });
}

export async function parseScheduleFile(file: File): Promise<ParsedDataset> {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith(".csv")) {
    const text = await file.text();
    return parseCsvContent(text, file.name);
  }
  if (lowerName.endsWith(".xlsx") || lowerName.endsWith(".xls")) {
    const buf = await file.arrayBuffer();
    return parseExcelBuffer(buf, file.name);
  }
  throw new Error(
    "Format file tidak didukung. Silakan unggah file berformat .csv, .xlsx, atau .xls."
  );
}
