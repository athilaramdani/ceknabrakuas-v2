export type ExternalCategory =
  | "Rapat"
  | "Praktikum"
  | "Kuliah"
  | "Asistensi"
  | "Organisasi"
  | "Pribadi";

export interface SupervisorRef {
  /** Primary canonical identifier: normalized NIM if present, else normalized lowercase name */
  id: string;
  nim: string | null;
  name: string;
  normalizedName: string;
  slot: number;
}

export interface SupervisorDirectoryEntry {
  id: string;
  nim: string | null;
  name: string;
  normalizedName: string;
  fromPengawasSheet: boolean;
}

export interface ExamSession {
  id: string;
  rowNumber: number;
  sequenceNo: string | null;
  dateIso: string; // YYYY-MM-DD
  dateRaw: string;
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  startMinutes: number;
  endMinutes: number;
  room: string;
  courseCode: string;
  courseName: string;
  className: string;
  isInternational: boolean;
  lecturerCode: string;
  coordinatorCode: string;
  classStudentCount: number | null;
  roomStudentCount: number | null;
  requiredSupervisors: number;
  examType: string;
  supervisors: SupervisorRef[];
  isHiddenRow: boolean;
  isExactDuplicate: boolean;
  duplicateOfId: string | null;
}

export interface ExternalActivity {
  id: string;
  title: string;
  dateIso: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  startMinutes: number;
  endMinutes: number;
  location: string;
  notes: string;
  category: ExternalCategory;
}

export interface CalendarEvent {
  id: string;
  kind: "exam" | "external";
  title: string;
  dateIso: string;
  startTime: string;
  endTime: string;
  startMinutes: number;
  endMinutes: number;
  room: string;
  className: string;
  courseCode: string;
  examType: string;
  lecturerCode: string;
  coordinatorCode: string;
  classStudentCount: number | null;
  roomStudentCount: number | null;
  isInternational: boolean;
  partners: SupervisorRef[];
  honorAmount: number;
  hasConflict: boolean;
  conflictIds: string[];
  /** Optional external metadata */
  category?: ExternalCategory;
  notes?: string;
  /** Source session id for exams */
  sessionId?: string;
  /** Layout computed fields for overlapping events on the same day */
  laneIndex: number;
  laneCount: number;
}

export type ConflictKind =
  | "exam-exam"
  | "exam-external"
  | "external-external";

export interface ConflictPair {
  id: string;
  dateIso: string;
  eventA: CalendarEvent;
  eventB: CalendarEvent;
  overlapStartMinutes: number;
  overlapEndMinutes: number;
  overlapMinutes: number;
  kind: ConflictKind;
}

export interface HonorSummary {
  totalAssignments: number;
  regularCount: number;
  internationalCount: number;
  regularHonor: number;
  internationalHonor: number;
  totalHonor: number;
  conflictCount: number;
}

export interface SupervisorRecap {
  id: string;
  nim: string | null;
  name: string;
  totalAssignments: number;
  regularCount: number;
  internationalCount: number;
  regularHonor: number;
  internationalHonor: number;
  totalHonor: number;
  conflictPairsCount: number;
  conflictingEventCount: number;
  hasConflict: boolean;
  activeDates: string[];
}

export interface SupervisorConflictReport {
  supervisor: SupervisorDirectoryEntry;
  conflicts: ConflictPair[];
  conflictingEventCount: number;
  totalAssignments: number;
}

export interface CalendarWeek {
  index: number; // 0-based
  label: string; // e.g. "Minggu 1"
  startDateIso: string; // First dataset date in this Mon-Sun week
  endDateIso: string; // Last dataset date in this Mon-Sun week
  mondayIso: string; // Calendar Monday of that week
  sundayIso: string; // Calendar Sunday of that week
  dates: string[]; // Dataset period dates falling in this week
}

export interface ParseDiagnostics {
  totalRawRows: number;
  validExamRows: number;
  hiddenRowsCount: number;
  exactDuplicateRowsCount: number;
  invalidRowsCount: number;
  emptyRowsCount: number;
  skippedSensitiveColumns: string[];
  detectedDelimiter: string | null;
  warnings: string[];
}

export interface ParsedDataset {
  fileName: string;
  fileType: "csv" | "xlsx" | "xls" | "demo";
  sourceSheet: string | null;
  hasPengawasSheet: boolean;
  headerRowIndex: number; // 1-based row number in original file
  parsedAtIso: string;
  sessions: ExamSession[];
  directory: SupervisorDirectoryEntry[];
  diagnostics: ParseDiagnostics;
}

export interface AppSettings {
  regularHonor: number;
  internationalHonor: number;
  excludeHiddenRows: boolean;
  deduplicateExactRows: boolean;
}

export type DateRangeMode = "all" | "week" | "custom";

export interface CalendarFilterState {
  rangeMode: DateRangeMode;
  selectedWeekIndex: number;
  customStartDate: string;
  customEndDate: string;
  onlyActiveDays: boolean;
  showExternal: boolean;
  showPartners: boolean;
  showHonor: boolean;
  includeOutOfRangeExternal: boolean;
}

export interface GlobalDashboardStats {
  totalSupervisors: number;
  totalValidSessions: number;
  totalAssignments: number;
  regularAssignments: number;
  internationalAssignments: number;
  totalHonorEstimate: number;
  supervisorsWithConflicts: number;
  totalConflictPairs: number;
  unfilledSessionsCount: number;
  unfilledSlotsCount: number;
  dateRangeStart: string | null;
  dateRangeEnd: string | null;
  totalPeriodDays: number;
  dailySessionCounts: Array<{
    dateIso: string;
    sessionCount: number;
    assignmentCount: number;
  }>;
}

export const DEFAULT_SETTINGS: AppSettings = {
  regularHonor: 30000,
  internationalHonor: 60000,
  excludeHiddenRows: true,
  deduplicateExactRows: true,
};

export const DEFAULT_CALENDAR_FILTER: CalendarFilterState = {
  rangeMode: "all",
  selectedWeekIndex: 0,
  customStartDate: "",
  customEndDate: "",
  onlyActiveDays: false,
  showExternal: true,
  showPartners: true,
  showHonor: true,
  includeOutOfRangeExternal: false,
};
