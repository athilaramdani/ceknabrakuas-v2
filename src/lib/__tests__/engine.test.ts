import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import {
  formatRupiah,
  generateCalendarWeeks,
  generateInclusiveDateRange,
  parseFlexibleDate,
  parseTimeRange,
} from "../date-utils";
import {
  buildPersonalIcsString,
  buildRecapCsvString,
  buildScheduleImageFilename,
  resolveScheduleImagePlan,
} from "../exporters";
import {
  isInternationalClass,
  parseCsvContent,
  parseExcelBuffer,
} from "../parser";
import {
  assignOverlapLanes,
  buildPersonalSchedule,
  computeAllSupervisorsAnalytics,
  computeDynamicHourBounds,
  computeVisibleCalendarDates,
  detectConflicts,
  getActiveSessions,
  getDatasetDatePeriod,
} from "../schedule-engine";
import {
  DEFAULT_CALENDAR_FILTER,
  DEFAULT_SETTINGS,
  type ExternalActivity,
} from "../types";
import { createDemoDataset } from "../demo-data";

describe("Date & Time Parsing", () => {
  it("parses Indonesian dates, ISO dates, DMY dates, and Excel serial numbers", () => {
    expect(parseFlexibleDate("Senin, 04 Januari 2027")?.dateIso).toBe("2027-01-04");
    expect(parseFlexibleDate("Selasa, 12 Januari 2027")?.dateIso).toBe("2027-01-12");
    expect(parseFlexibleDate("Rabu, 31 Des 2026")?.dateIso).toBe("2026-12-31");
    expect(parseFlexibleDate("2027-01-04")?.dateIso).toBe("2027-01-04");
    expect(parseFlexibleDate("04/01/2027")?.dateIso).toBe("2027-01-04");
    // Excel serial 46391 corresponds to 2027-01-04
    expect(parseFlexibleDate(46391)?.dateIso).toBe("2027-01-04");
    expect(parseFlexibleDate("invalid date")).toBeNull();
  });

  it("parses time ranges including late evening exams up to 22:00 WIB", () => {
    expect(parseTimeRange("08.00 - 10.15 WIB")).toEqual({
      startTime: "08:00",
      endTime: "10:15",
      startMinutes: 480,
      endMinutes: 615,
    });
    expect(parseTimeRange("20.00 - 22.00 WIB")).toEqual({
      startTime: "20:00",
      endTime: "22:00",
      startMinutes: 1200,
      endMinutes: 1320,
    });
    expect(parseTimeRange("10:15-12:00")).toEqual({
      startTime: "10:15",
      endTime: "12:00",
      startMinutes: 615,
      endMinutes: 720,
    });
    expect(parseTimeRange("14:00 - 13:00")).toBeNull();
  });

  it("generates inclusive multi-week and cross-month date ranges & Monday-Sunday weeks", () => {
    const crossMonth = generateInclusiveDateRange("2026-12-28", "2027-01-05");
    expect(crossMonth).toHaveLength(9);
    expect(crossMonth[0]).toBe("2026-12-28");
    expect(crossMonth[3]).toBe("2026-12-31");
    expect(crossMonth[4]).toBe("2027-01-01");
    expect(crossMonth[8]).toBe("2027-01-05");

    const weeks = generateCalendarWeeks(crossMonth);
    expect(weeks).toHaveLength(2);
    expect(weeks[0].dates).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
    expect(weeks[1].dates).toEqual(["2027-01-04", "2027-01-05"]);
  });
});

describe("CSV & Excel Parser (Auto-Header, Parity, Hidden Rows, PII Stripping)", () => {
  it("auto-detects header after arbitrary rules rows, handles BOM, quoted multiline fields, 3 supervisor slots, and strips sensitive columns", () => {
    const csv = [
      "\uFEFFPERATURAN UJIAN;;;;;;",
      "Baris aturan 1;;;;;;",
      "Baris aturan 2;;;;;;",
      ";;;;;;",
      "#;Tanggal;Jam;Ruangan;Kode MK;Nama MK;Kelas;Jumlah Pengawas;NIM (Pengawas 1);Nama Lengkap (Pengawas 1);Nomor HP (Pengawas 1);BANK/ NOREK/ATAS NAMA (Pengawas 1);NIM (Pengawas 2);Nama Lengkap (Pengawas 2);NIM (Pengawas 3);Nama Lengkap (Pengawas 3)",
      '1;Senin, 04 Januari 2027;08.00 - 10.15 WIB;TULT 0601;MK01;"STRUKTUR\nDATA";BS1IF-49-INT01;3;10301001;Andi Wijaya;08123456789;BCA 1234567890;10301002;Budi Santoso;10301003;Citra Dewi',
      ";;;;;;;;;;;;;;;",
      "2;;;;;;;;;;;;;;;",
    ].join("\r\n");

    const parsed = parseCsvContent(csv, "test.csv");
    expect(parsed.headerRowIndex).toBe(5);
    expect(parsed.sessions).toHaveLength(1);
    expect(parsed.sessions[0].courseName).toBe("STRUKTUR DATA");
    expect(parsed.sessions[0].isInternational).toBe(true);
    expect(parsed.sessions[0].supervisors).toHaveLength(3);
    expect(parsed.sessions[0].supervisors[0].id).toBe("nim:10301001");
    expect(parsed.diagnostics.skippedSensitiveColumns).toEqual([
      "Nomor HP (Pengawas 1)",
      "BANK/ NOREK/ATAS NAMA (Pengawas 1)",
    ]);
    expect(parsed.diagnostics.emptyRowsCount).toBe(2);
    // Ensure sensitive phone/bank strings are never present in parsed output
    const serialized = JSON.stringify(parsed);
    expect(serialized).not.toContain("08123456789");
    expect(serialized).not.toContain("1234567890");
  });

  it("parses Excel with PENGAWAS + Jadwal sheets (case-insensitive), hidden rows, parallel rooms, exact duplicates, and matches CSV parity", () => {
    const jadwalRows = [
      ["PERATURAN"],
      [""],
      [
        "#",
        "Tanggal",
        "Jam",
        "Ruangan",
        "Kode MK",
        "Nama MK",
        "Kelas",
        "Jumlah Pengawas",
        "NIM (Pengawas 1)",
        "Nama Lengkap (Pengawas 1)",
        "NIM (Pengawas 2)",
        "Nama Lengkap (Pengawas 2)",
      ],
      // Row 4 (index 3): visible exam Room A
      [1, "Senin, 04 Januari 2027", "08.00 - 10.15 WIB", "E301", "MK1", "ALGORITMA", "BS1IF-49-REG-01", 2, "10301001", "andi wijaya", "10301002", "Budi"],
      // Row 5 (index 4): parallel exam Room B (MUST NOT be deduplicated!)
      [2, "Senin, 04 Januari 2027", "08.00 - 10.15 WIB", "E302", "MK1", "ALGORITMA", "BS1IF-49-REG-01", 2, "10301003", "Citra", "", ""],
      // Row 6 (index 5): exact duplicate of Row 4 (SHOULD be flagged as exact duplicate)
      [3, "Senin, 04 Januari 2027", "08.00 - 10.15 WIB", "E301", "MK1", "ALGORITMA", "BS1IF-49-REG-01", 2, "10301001", "andi wijaya", "10301002", "Budi"],
      // Row 7 (index 6): hidden row (SHOULD be marked isHiddenRow = true)
      [4, 46394, "14.00 - 16.15 WIB", "E303", "MK2", "LOGIKA", "BS1DS-50-REG-02", 1, "10301001", "Andi Wijaya", "", ""],
    ];

    const pengawasRows = [
      ["Daftar Pengawas"],
      ["#", "NIM", "Nama Lengkap", "Nomor HP", "BANK/ NOREK/ATAS NAMA", "TOTAL JADWAL"],
      [1, "10301001", "Andi Wijaya Canonical", "089999999", "MANDIRI 99999", 99],
    ];

    const wb = XLSX.utils.book_new();
    const wsPengawas = XLSX.utils.aoa_to_sheet(pengawasRows);
    const wsJadwal = XLSX.utils.aoa_to_sheet(jadwalRows);
    // Mark index 6 (row 7) as hidden
    wsJadwal["!rows"] = [];
    wsJadwal["!rows"][6] = { hidden: true };

    // Put PENGAWAS first to ensure Jadwal is prioritized case-insensitively
    XLSX.utils.book_append_sheet(wb, wsPengawas, "PENGAWAS");
    XLSX.utils.book_append_sheet(wb, wsJadwal, "jadwal");

    const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    const parsed = parseExcelBuffer(buf, "sample.xlsx");

    expect(parsed.sourceSheet).toBe("jadwal");
    expect(parsed.hasPengawasSheet).toBe(true);
    expect(parsed.sessions).toHaveLength(4);
    expect(parsed.diagnostics.hiddenRowsCount).toBe(1);
    expect(parsed.diagnostics.exactDuplicateRowsCount).toBe(1);

    // Canonical name enriched from PENGAWAS sheet by NIM, NOT counted as 99 from TOTAL JADWAL
    expect(parsed.sessions[0].supervisors[0].name).toBe("Andi Wijaya Canonical");

    // Active sessions with default settings: excludes hidden row (idx 6) and exact duplicate (idx 5), keeps parallel room B!
    const active = getActiveSessions(parsed, DEFAULT_SETTINGS);
    expect(active).toHaveLength(2);
    expect(active.map((s) => s.room)).toEqual(["E301", "E302"]);

    // Excel serial date 46394 parsed properly on the hidden row (2027-01-07)
    const hiddenSession = parsed.sessions.find((s) => s.isHiddenRow);
    expect(hiddenSession?.dateIso).toBe("2027-01-07");

    // Verify CSV parity for the 2 visible non-duplicate rows
    const csvEquivalent = jadwalRows
      .slice(0, 5)
      .map((r) => r.join(";"))
      .join("\n");
    const parsedCsv = parseCsvContent(csvEquivalent, "sample.csv");
    expect(parsedCsv.sessions).toHaveLength(2);
    expect(parsedCsv.sessions.map((s) => `${s.dateIso}|${s.startTime}|${s.room}`)).toEqual(
      active.map((s) => `${s.dateIso}|${s.startTime}|${s.room}`)
    );
  });

  it("throws informative error for invalid files without schedule headers", () => {
    expect(() => parseCsvContent("hello;world\nfoo;bar", "bad.csv")).toThrow(
      /Header tabel jadwal tidak ditemukan/i
    );
  });
});

describe("Dynamic Calendar, Conflict Detection & Honor Calculation", () => {
  it("identifies INT classes case-insensitively", () => {
    expect(isInternationalClass("BS1IF-49-INT01")).toBe(true);
    expect(isInternationalClass("BS1IF-48-INT02")).toBe(true);
    expect(isInternationalClass("BS1IT-49-REG-01-INT")).toBe(true);
    expect(isInternationalClass("BS1IF-49-REG-01")).toBe(false);
    expect(isInternationalClass("BS1DS-47-REG-GAB010203")).toBe(false);
  });

  it("handles multi-week calendar (9 days Mon 4 Jan – Tue 12 Jan), empty day preserved, week filter + active days combinator", () => {
    const demo = createDemoDataset();
    const sessions = getActiveSessions(demo, DEFAULT_SETTINGS);
    const period = getDatasetDatePeriod(sessions);

    expect(period.startDateIso).toBe("2027-01-04");
    expect(period.endDateIso).toBe("2027-01-12");
    expect(period.allDates).toHaveLength(9);
    // Empty Tuesday 2027-01-05 MUST be included by default!
    expect(period.allDates).toContain("2027-01-05");
    // Two weeks (Mon-Sun): Week 1 = Jan 4..10, Week 2 = Jan 11..12
    expect(period.weeks).toHaveLength(2);
    expect(period.weeks[0].dates).toHaveLength(7);
    expect(period.weeks[1].dates).toEqual(["2027-01-11", "2027-01-12"]);

    // Raka Pratama personal schedule
    const raka = buildPersonalSchedule(
      sessions,
      "nim:103012400001",
      [],
      DEFAULT_SETTINGS
    );

    // Default calendar shows all 9 days even for days Raka doesn't supervise (e.g. Fri 8 Jan, Sun 10 Jan, Tue 5 Jan)
    const defaultView = computeVisibleCalendarDates({
      datasetDates: period.allDates,
      weeks: period.weeks,
      filter: DEFAULT_CALENDAR_FILTER,
      activeExamDates: raka.activeExamDates,
      externalDates: new Set(),
    });
    expect(defaultView.visibleDates).toHaveLength(9);

    // Week 1 + onlyActiveDays ON -> only days in Week 1 where Raka has exams
    const week1Active = computeVisibleCalendarDates({
      datasetDates: period.allDates,
      weeks: period.weeks,
      filter: {
        ...DEFAULT_CALENDAR_FILTER,
        rangeMode: "week",
        selectedWeekIndex: 0,
        onlyActiveDays: true,
      },
      activeExamDates: raka.activeExamDates,
      externalDates: new Set(),
    });
    expect(week1Active.visibleDates).toEqual([
      "2027-01-04",
      "2027-01-06",
      "2027-01-07",
      "2027-01-09",
    ]);
  });

  it("enforces strict conflict logic: same-date overlap conflicts, touching boundaries do NOT, different Mondays do NOT, external conflicts DO", () => {
    const demo = createDemoDataset();
    const sessions = getActiveSessions(demo, DEFAULT_SETTINGS);

    // Nadia Kusuma has:
    // - Mon 4 Jan 08:00-10:15 AND Mon 4 Jan 10:15-12:00 (touching boundary -> NO conflict!)
    // - Mon 11 Jan 14:00-16:15 (different week Monday -> NO conflict!)
    const nadiaClean = buildPersonalSchedule(
      sessions,
      "nim:103012400002",
      [],
      DEFAULT_SETTINGS
    );
    expect(nadiaClean.conflicts).toHaveLength(0);

    // Add two overlapping external activities (one overlaps exam on Wed 6 Jan 10:45-13:00, and both overlap each other)
    const externals: ExternalActivity[] = [
      {
        id: "ext1",
        title: "Rapat Lab",
        dateIso: "2027-01-06",
        startTime: "12:00",
        endTime: "14:00",
        startMinutes: 720,
        endMinutes: 840,
        location: "Lab IF",
        notes: "",
        category: "Rapat",
      },
      {
        id: "ext2",
        title: "Asistensi",
        dateIso: "2027-01-06",
        startTime: "13:30",
        endTime: "15:00",
        startMinutes: 810,
        endMinutes: 900,
        location: "Ruang A",
        notes: "",
        category: "Asistensi",
      },
    ];

    const nadiaWithExt = buildPersonalSchedule(
      sessions,
      "nim:103012400002",
      externals,
      DEFAULT_SETTINGS
    );
    expect(nadiaWithExt.conflicts).toHaveLength(2);
    expect(nadiaWithExt.conflicts.map((c) => c.kind).sort()).toEqual([
      "exam-external",
      "external-external",
    ]);
    // External activities MUST NOT affect honor!
    expect(nadiaWithExt.overallHonor.totalHonor).toBe(
      nadiaClean.overallHonor.totalHonor
    );

    // Raka Pratama has Mon 4 Jan 08:00-10:15 overlapping Mon 4 Jan 09:00-11:00
    // AND Mon 11 Jan 08:00-10:15 (MUST NOT conflict with Mon 4 Jan!)
    const raka = buildPersonalSchedule(
      sessions,
      "nim:103012400001",
      [],
      DEFAULT_SETTINGS
    );
    expect(raka.conflicts).toHaveLength(1);
    expect(raka.conflicts[0].dateIso).toBe("2027-01-04");
    expect(raka.conflicts[0].overlapMinutes).toBe(75); // 09:00..10:15

    // Verify overlap lane layout puts the 2 conflicting Monday events side-by-side
    const mon4Events = raka.allEvents.filter((e) => e.dateIso === "2027-01-04");
    const laidOut = assignOverlapLanes(mon4Events);
    const conflictCards = laidOut.filter((e) => e.hasConflict);
    expect(conflictCards).toHaveLength(2);
    expect(conflictCards.every((c) => c.laneCount === 2)).toBe(true);
    expect(new Set(conflictCards.map((c) => c.laneIndex)).size).toBe(2);

    // Verify dynamic hour bounds expand past 21:00 for Raka's 20:00-22:00 exam!
    const bounds = computeDynamicHourBounds(raka.allEvents);
    expect(bounds.endHour).toBeGreaterThanOrEqual(22);
  });

  it("calculates honor accurately (default Rp30k/Rp60k & custom rates) and detects global conflicts", () => {
    const demo = createDemoDataset();
    const sessions = getActiveSessions(demo, DEFAULT_SETTINGS);
    const { recaps, conflictReports, globalStats } =
      computeAllSupervisorsAnalytics(demo, sessions, DEFAULT_SETTINGS);

    // Raka Pratama in demo: 5 Regular + 4 INT = 9 assignments = 150,000 + 240,000 = 390,000
    const rakaRecap = recaps.find((r) => r.id === "nim:103012400001");
    expect(rakaRecap).toBeDefined();
    expect(rakaRecap!.regularCount).toBe(5);
    expect(rakaRecap!.internationalCount).toBe(4);
    expect(rakaRecap!.totalAssignments).toBe(9);
    expect(rakaRecap!.totalHonor).toBe(390000);
    expect(formatRupiah(rakaRecap!.totalHonor)).toBe("Rp390.000");

    // Custom honor rate recalculation
    const customAnalytics = computeAllSupervisorsAnalytics(demo, sessions, {
      ...DEFAULT_SETTINGS,
      regularHonor: 40000,
      internationalHonor: 80000,
    });
    const rakaCustom = customAnalytics.recaps.find(
      (r) => r.id === "nim:103012400001"
    );
    expect(rakaCustom!.totalHonor).toBe(5 * 40000 + 4 * 80000);

    // Global conflict check catches both Raka and Dimas
    expect(conflictReports).toHaveLength(2);
    expect(globalStats.supervisorsWithConflicts).toBe(2);
    expect(globalStats.unfilledSessionsCount).toBe(1);
    expect(globalStats.unfilledSlotsCount).toBe(1);
  });

  it("exports valid Asia/Jakarta ICS and PII-free recap CSV", () => {
    const demo = createDemoDataset();
    const sessions = getActiveSessions(demo, DEFAULT_SETTINGS);
    const raka = buildPersonalSchedule(
      sessions,
      "nim:103012400001",
      [],
      DEFAULT_SETTINGS
    );
    const ics = buildPersonalIcsString(raka.allEvents, "Raka Pratama");
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("TZID:Asia/Jakarta");
    expect(ics).toContain("DTSTART;TZID=Asia/Jakarta:20270104T080000");
    expect(ics).toContain("DTEND;TZID=Asia/Jakarta:20270104T101500");
    expect(ics).toContain("END:VCALENDAR");

    const { recaps } = computeAllSupervisorsAnalytics(
      demo,
      sessions,
      DEFAULT_SETTINGS
    );
    const csv = buildRecapCsvString(recaps);
    expect(csv).toContain("Estimasi Total Honor");
    expect(csv).not.toMatch(/nomor hp|rekening|bank/i);
  });

  it("resolves Simpan Jadwal image scope cleanly (Keseluruhan vs Mingguan vs Filter Aktif)", () => {
    const demo = createDemoDataset();
    const sessions = getActiveSessions(demo, DEFAULT_SETTINGS);
    const period = getDatasetDatePeriod(sessions);
    const raka = buildPersonalSchedule(
      sessions,
      "nim:103012400001",
      [],
      DEFAULT_SETTINGS
    );

    const allPlan = resolveScheduleImagePlan({
      scope: { kind: "all" },
      datasetDates: period.allDates,
      weeks: period.weeks,
      currentVisibleDates: period.allDates,
      currentScopeLabel: "Seluruh Periode UAS",
      allEvents: raka.allEvents,
      activeExamDates: raka.activeExamDates,
      onlyActiveDays: false,
      includeExternal: true,
    });
    expect(allPlan.dates).toHaveLength(9);
    expect(allPlan.examCountInScope).toBe(9);
    expect(buildScheduleImageFilename("Raka Pratama", allPlan.scopeSlug, "png")).toBe(
      "jadwal-uas-raka-pratama-keseluruhan.png"
    );

    const week1Plan = resolveScheduleImagePlan({
      scope: { kind: "week", weekIndex: 0 },
      datasetDates: period.allDates,
      weeks: period.weeks,
      currentVisibleDates: period.weeks[0].dates,
      currentScopeLabel: "Minggu 1",
      allEvents: raka.allEvents,
      activeExamDates: raka.activeExamDates,
      onlyActiveDays: false,
      includeExternal: true,
    });
    expect(week1Plan.dates).toHaveLength(7);
    expect(week1Plan.examCountInScope).toBe(7);
    expect(buildScheduleImageFilename("Raka Pratama", week1Plan.scopeSlug, "jpeg")).toBe(
      "jadwal-uas-raka-pratama-minggu-1.jpg"
    );

    const week2ActivePlan = resolveScheduleImagePlan({
      scope: { kind: "week", weekIndex: 1 },
      datasetDates: period.allDates,
      weeks: period.weeks,
      currentVisibleDates: period.weeks[1].dates,
      currentScopeLabel: "Minggu 2",
      allEvents: raka.allEvents,
      activeExamDates: raka.activeExamDates,
      onlyActiveDays: true,
      includeExternal: true,
    });
    expect(week2ActivePlan.dates).toEqual(["2027-01-11", "2027-01-12"]);
    expect(week2ActivePlan.examCountInScope).toBe(2);
    expect(buildScheduleImageFilename("Raka Pratama", week2ActivePlan.scopeSlug, "png")).toBe(
      "jadwal-uas-raka-pratama-minggu-2.png"
    );
  });
});

// Sanity check for detectConflicts directly on empty array
describe("Edge cases", () => {
  it("handles empty event lists gracefully", () => {
    const res = detectConflicts([]);
    expect(res.conflicts).toEqual([]);
    expect(res.conflictingEventIds.size).toBe(0);
    expect(computeDynamicHourBounds([])).toEqual({ startHour: 7, endHour: 18 });
  });
});
