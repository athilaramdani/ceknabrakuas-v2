import {
  generateCalendarWeeks,
  generateInclusiveDateRange,
} from "./date-utils";
import type {
  AppSettings,
  CalendarEvent,
  CalendarFilterState,
  CalendarWeek,
  ConflictKind,
  ConflictPair,
  ExamSession,
  ExternalActivity,
  GlobalDashboardStats,
  HonorSummary,
  ParsedDataset,
  SupervisorConflictReport,
  SupervisorDirectoryEntry,
  SupervisorRecap,
} from "./types";

/**
 * Applies non-destructive settings filters (hidden rows & exact duplicate rows)
 * without re-parsing the original uploaded file.
 */
export function getActiveSessions(
  dataset: ParsedDataset,
  settings: AppSettings
): ExamSession[] {
  return dataset.sessions.filter((s) => {
    if (settings.excludeHiddenRows && s.isHiddenRow) return false;
    if (settings.deduplicateExactRows && s.isExactDuplicate) return false;
    return true;
  });
}

/**
 * Computes the full inclusive dataset date range (min date -> max date)
 * BEFORE any supervisor filter is applied.
 */
export function getDatasetDatePeriod(sessions: ExamSession[]): {
  startDateIso: string | null;
  endDateIso: string | null;
  allDates: string[];
  weeks: CalendarWeek[];
} {
  if (sessions.length === 0) {
    return {
      startDateIso: null,
      endDateIso: null,
      allDates: [],
      weeks: [],
    };
  }

  let minDate = sessions[0].dateIso;
  let maxDate = sessions[0].dateIso;
  for (const s of sessions) {
    if (s.dateIso < minDate) minDate = s.dateIso;
    if (s.dateIso > maxDate) maxDate = s.dateIso;
  }

  const allDates = generateInclusiveDateRange(minDate, maxDate);
  const weeks = generateCalendarWeeks(allDates);

  return {
    startDateIso: minDate,
    endDateIso: maxDate,
    allDates,
    weeks,
  };
}

/**
 * Strict time overlap check:
 * startA < endB && startB < endA (on the exact same calendar dateIso).
 * Adjacent events (endA === startB) are NOT conflicts.
 */
export function doEventsConflict(a: CalendarEvent, b: CalendarEvent): boolean {
  if (a.dateIso !== b.dateIso) return false;
  return a.startMinutes < b.endMinutes && b.startMinutes < a.endMinutes;
}

export function detectConflicts(events: CalendarEvent[]): {
  conflicts: ConflictPair[];
  conflictingEventIds: Set<string>;
} {
  const conflicts: ConflictPair[] = [];
  const conflictingEventIds = new Set<string>();

  // Group by actual calendar dateIso so Mon week 1 and Mon week 2 NEVER collide
  const byDate = new Map<string, CalendarEvent[]>();
  for (const ev of events) {
    const list = byDate.get(ev.dateIso);
    if (list) list.push(ev);
    else byDate.set(ev.dateIso, [ev]);
  }

  for (const [dateIso, dayEvents] of byDate.entries()) {
    const sorted = [...dayEvents].sort(
      (a, b) => a.startMinutes - b.startMinutes || a.endMinutes - b.endMinutes
    );

    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        const a = sorted[i];
        const b = sorted[j];
        if (b.startMinutes >= a.endMinutes) {
          // Since sorted by startMinutes, no later event can overlap `a`
          break;
        }
        if (doEventsConflict(a, b)) {
          const overlapStart = Math.max(a.startMinutes, b.startMinutes);
          const overlapEnd = Math.min(a.endMinutes, b.endMinutes);
          const kind: ConflictKind =
            a.kind === "exam" && b.kind === "exam"
              ? "exam-exam"
              : a.kind === "external" && b.kind === "external"
                ? "external-external"
                : "exam-external";

          conflicts.push({
            id: `${a.id}__${b.id}`,
            dateIso,
            eventA: a,
            eventB: b,
            overlapStartMinutes: overlapStart,
            overlapEndMinutes: overlapEnd,
            overlapMinutes: overlapEnd - overlapStart,
            kind,
          });
          conflictingEventIds.add(a.id);
          conflictingEventIds.add(b.id);
        }
      }
    }
  }

  conflicts.sort(
    (a, b) =>
      a.dateIso.localeCompare(b.dateIso) ||
      a.overlapStartMinutes - b.overlapStartMinutes
  );

  return { conflicts, conflictingEventIds };
}

/**
 * Interval-graph lane packing for a single day's events so overlapping events
 * sit cleanly side-by-side without occluding each other.
 */
export function assignOverlapLanes(dayEvents: CalendarEvent[]): CalendarEvent[] {
  if (dayEvents.length === 0) return [];

  const sorted = [...dayEvents].sort(
    (a, b) =>
      a.startMinutes - b.startMinutes ||
      b.endMinutes - a.endMinutes ||
      a.id.localeCompare(b.id)
  );

  // Partition into connected overlapping clusters
  const clusters: CalendarEvent[][] = [];
  let currentCluster: CalendarEvent[] = [];
  let clusterMaxEnd = -1;

  for (const ev of sorted) {
    if (currentCluster.length === 0 || ev.startMinutes < clusterMaxEnd) {
      currentCluster.push(ev);
      clusterMaxEnd = Math.max(clusterMaxEnd, ev.endMinutes);
    } else {
      clusters.push(currentCluster);
      currentCluster = [ev];
      clusterMaxEnd = ev.endMinutes;
    }
  }
  if (currentCluster.length > 0) {
    clusters.push(currentCluster);
  }

  const laidOut: CalendarEvent[] = [];

  for (const cluster of clusters) {
    const laneEnds: number[] = [];
    const assignments: Array<{ ev: CalendarEvent; lane: number }> = [];

    for (const ev of cluster) {
      let chosenLane = -1;
      for (let l = 0; l < laneEnds.length; l++) {
        if (laneEnds[l] <= ev.startMinutes) {
          chosenLane = l;
          laneEnds[l] = ev.endMinutes;
          break;
        }
      }
      if (chosenLane === -1) {
        chosenLane = laneEnds.length;
        laneEnds.push(ev.endMinutes);
      }
      assignments.push({ ev, lane: chosenLane });
    }

    const totalLanes = Math.max(1, laneEnds.length);
    for (const { ev, lane } of assignments) {
      laidOut.push({
        ...ev,
        laneIndex: lane,
        laneCount: totalLanes,
      });
    }
  }

  return laidOut;
}

export function sessionToCalendarEvent(
  session: ExamSession,
  supervisorId: string,
  settings: AppSettings
): CalendarEvent {
  const partners = session.supervisors.filter((s) => s.id !== supervisorId);
  const honorAmount = session.isInternational
    ? settings.internationalHonor
    : settings.regularHonor;

  return {
    id: `exam-${session.id}-${supervisorId}`,
    kind: "exam",
    title: session.courseName,
    dateIso: session.dateIso,
    startTime: session.startTime,
    endTime: session.endTime,
    startMinutes: session.startMinutes,
    endMinutes: session.endMinutes,
    room: session.room,
    className: session.className,
    courseCode: session.courseCode,
    examType: session.examType,
    lecturerCode: session.lecturerCode,
    coordinatorCode: session.coordinatorCode,
    classStudentCount: session.classStudentCount,
    roomStudentCount: session.roomStudentCount,
    isInternational: session.isInternational,
    partners,
    honorAmount,
    hasConflict: false,
    conflictIds: [],
    sessionId: session.id,
    laneIndex: 0,
    laneCount: 1,
  };
}

export function externalToCalendarEvent(
  ext: ExternalActivity
): CalendarEvent {
  return {
    id: `ext-${ext.id}`,
    kind: "external",
    title: ext.title,
    dateIso: ext.dateIso,
    startTime: ext.startTime,
    endTime: ext.endTime,
    startMinutes: ext.startMinutes,
    endMinutes: ext.endMinutes,
    room: ext.location || "Eksternal",
    className: ext.category,
    courseCode: "",
    examType: "Kegiatan Eksternal",
    lecturerCode: "",
    coordinatorCode: "",
    classStudentCount: null,
    roomStudentCount: null,
    isInternational: false,
    partners: [],
    honorAmount: 0, // External activities NEVER count toward honor
    hasConflict: false,
    conflictIds: [],
    category: ext.category,
    notes: ext.notes,
    laneIndex: 0,
    laneCount: 1,
  };
}

export function calculateHonorSummary(
  examEvents: CalendarEvent[],
  settings: AppSettings,
  conflictCount = 0
): HonorSummary {
  let regularCount = 0;
  let internationalCount = 0;

  for (const ev of examEvents) {
    if (ev.kind !== "exam") continue;
    if (ev.isInternational) {
      internationalCount += 1;
    } else {
      regularCount += 1;
    }
  }

  const regularHonor = regularCount * settings.regularHonor;
  const internationalHonor = internationalCount * settings.internationalHonor;

  return {
    totalAssignments: regularCount + internationalCount,
    regularCount,
    internationalCount,
    regularHonor,
    internationalHonor,
    totalHonor: regularHonor + internationalHonor,
    conflictCount,
  };
}

export interface PersonalScheduleResult {
  allEvents: CalendarEvent[];
  examEvents: CalendarEvent[];
  externalEvents: CalendarEvent[];
  conflicts: ConflictPair[];
  /** Always reflects ALL assignments of this supervisor, unaffected by calendar view filters */
  overallHonor: HonorSummary;
  activeExamDates: Set<string>;
}

export function buildPersonalSchedule(
  sessions: ExamSession[],
  supervisorId: string,
  externalActivities: ExternalActivity[],
  settings: AppSettings,
  includeExternal = true
): PersonalScheduleResult {
  const matchedSessions = sessions.filter((s) =>
    s.supervisors.some((sup) => sup.id === supervisorId)
  );

  const examEvents = matchedSessions.map((s) =>
    sessionToCalendarEvent(s, supervisorId, settings)
  );
  const externalEvents = includeExternal
    ? externalActivities.map(externalToCalendarEvent)
    : [];

  const combinedRaw = [...examEvents, ...externalEvents];
  const { conflicts, conflictingEventIds } = detectConflicts(combinedRaw);

  // Attach conflict metadata to each event
  const conflictMap = new Map<string, string[]>();
  for (const c of conflicts) {
    conflictMap.set(c.eventA.id, [
      ...(conflictMap.get(c.eventA.id) || []),
      c.eventB.id,
    ]);
    conflictMap.set(c.eventB.id, [
      ...(conflictMap.get(c.eventB.id) || []),
      c.eventA.id,
    ]);
  }

  const annotated = combinedRaw.map((ev) => ({
    ...ev,
    hasConflict: conflictingEventIds.has(ev.id),
    conflictIds: conflictMap.get(ev.id) || [],
  }));

  const annotatedExam = annotated.filter((e) => e.kind === "exam");
  const annotatedExt = annotated.filter((e) => e.kind === "external");

  const activeExamDates = new Set(annotatedExam.map((e) => e.dateIso));
  const overallHonor = calculateHonorSummary(
    annotatedExam,
    settings,
    conflicts.length
  );

  return {
    allEvents: annotated,
    examEvents: annotatedExam,
    externalEvents: annotatedExt,
    conflicts,
    overallHonor,
    activeExamDates,
  };
}

/**
 * Computes visible dates for the calendar according to rangeMode, weeks, custom range,
 * onlyActiveDays checkbox, and optional out-of-range external activity expansion.
 */
export function computeVisibleCalendarDates(params: {
  datasetDates: string[];
  weeks: CalendarWeek[];
  filter: CalendarFilterState;
  activeExamDates: Set<string>;
  externalDates: Set<string>;
}): {
  visibleDates: string[];
  outOfPeriodExternalDates: string[];
} {
  const { datasetDates, weeks, filter, activeExamDates, externalDates } = params;

  const datasetDateSet = new Set(datasetDates);
  const outOfPeriodExternalDates = [...externalDates]
    .filter((d) => !datasetDateSet.has(d))
    .sort();

  let baseDates: string[] = [];

  if (filter.rangeMode === "all") {
    if (
      filter.includeOutOfRangeExternal &&
      filter.showExternal &&
      outOfPeriodExternalDates.length > 0 &&
      datasetDates.length > 0
    ) {
      const allSorted = [...datasetDates, ...outOfPeriodExternalDates].sort();
      baseDates = generateInclusiveDateRange(
        allSorted[0],
        allSorted[allSorted.length - 1]
      );
    } else {
      baseDates = [...datasetDates];
    }
  } else if (filter.rangeMode === "week") {
    const wk = weeks[filter.selectedWeekIndex] ?? weeks[0];
    baseDates = wk ? [...wk.dates] : [];
  } else if (filter.rangeMode === "custom") {
    const start = filter.customStartDate || datasetDates[0] || "";
    const end =
      filter.customEndDate || datasetDates[datasetDates.length - 1] || start;
    if (start && end && start <= end) {
      baseDates = generateInclusiveDateRange(start, end);
    } else {
      baseDates = [...datasetDates];
    }
  }

  if (filter.onlyActiveDays) {
    baseDates = baseDates.filter((d) => activeExamDates.has(d));
  }

  return {
    visibleDates: baseDates,
    outOfPeriodExternalDates,
  };
}

/**
 * Computes dynamic vertical hour bounds from the displayed events.
 * NEVER hardcoded to stop at 21:00 — automatically expands for 22:00+ exams!
 */
export function computeDynamicHourBounds(events: CalendarEvent[]): {
  startHour: number;
  endHour: number;
} {
  if (events.length === 0) {
    return { startHour: 7, endHour: 18 };
  }

  let minMin = 24 * 60;
  let maxMin = 0;

  for (const ev of events) {
    if (ev.startMinutes < minMin) minMin = ev.startMinutes;
    if (ev.endMinutes > maxMin) maxMin = ev.endMinutes;
  }

  const startHour = Math.max(0, Math.min(7, Math.floor(minMin / 60)));
  const ceilEnd = Math.ceil(maxMin / 60);
  // Add a clean 1-hour breathing room when possible, up to 24:00
  const endHour = Math.min(24, Math.max(18, ceilEnd + (ceilEnd < 24 ? 1 : 0)));

  return { startHour, endHour };
}

/**
 * Computes recaps AND global exam-exam conflict reports for EVERY supervisor at once.
 */
export function computeAllSupervisorsAnalytics(
  dataset: ParsedDataset,
  sessions: ExamSession[],
  settings: AppSettings
): {
  recaps: SupervisorRecap[];
  conflictReports: SupervisorConflictReport[];
  globalStats: GlobalDashboardStats;
} {
  // Index sessions per supervisor in O(N)
  const sessionsBySup = new Map<string, ExamSession[]>();
  const dirById = new Map<string, SupervisorDirectoryEntry>();

  for (const d of dataset.directory) {
    dirById.set(d.id, d);
  }

  let totalAssignments = 0;
  let regularAssignments = 0;
  let internationalAssignments = 0;
  let unfilledSessionsCount = 0;
  let unfilledSlotsCount = 0;

  const dailySessionMap = new Map<
    string,
    { sessionCount: number; assignmentCount: number }
  >();

  for (const s of sessions) {
    const entry = dailySessionMap.get(s.dateIso) ?? {
      sessionCount: 0,
      assignmentCount: 0,
    };
    entry.sessionCount += 1;
    entry.assignmentCount += s.supervisors.length;
    dailySessionMap.set(s.dateIso, entry);

    if (s.requiredSupervisors > s.supervisors.length) {
      unfilledSessionsCount += 1;
      unfilledSlotsCount += s.requiredSupervisors - s.supervisors.length;
    }

    for (const sup of s.supervisors) {
      totalAssignments += 1;
      if (s.isInternational) internationalAssignments += 1;
      else regularAssignments += 1;

      if (!dirById.has(sup.id)) {
        dirById.set(sup.id, {
          id: sup.id,
          nim: sup.nim,
          name: sup.name,
          normalizedName: sup.normalizedName,
          fromPengawasSheet: false,
        });
      }

      const list = sessionsBySup.get(sup.id);
      if (list) list.push(s);
      else sessionsBySup.set(sup.id, [s]);
    }
  }

  const recaps: SupervisorRecap[] = [];
  const conflictReports: SupervisorConflictReport[] = [];
  let totalConflictPairs = 0;

  for (const [supId, supSessions] of sessionsBySup.entries()) {
    const dir = dirById.get(supId)!;
    const examEvents = supSessions.map((s) =>
      sessionToCalendarEvent(s, supId, settings)
    );
    const { conflicts, conflictingEventIds } = detectConflicts(examEvents);

    let regCount = 0;
    let intCount = 0;
    const activeDateSet = new Set<string>();

    for (const s of supSessions) {
      activeDateSet.add(s.dateIso);
      if (s.isInternational) intCount += 1;
      else regCount += 1;
    }

    const regularHonor = regCount * settings.regularHonor;
    const internationalHonor = intCount * settings.internationalHonor;

    recaps.push({
      id: dir.id,
      nim: dir.nim,
      name: dir.name,
      totalAssignments: regCount + intCount,
      regularCount: regCount,
      internationalCount: intCount,
      regularHonor,
      internationalHonor,
      totalHonor: regularHonor + internationalHonor,
      conflictPairsCount: conflicts.length,
      conflictingEventCount: conflictingEventIds.size,
      hasConflict: conflicts.length > 0,
      activeDates: [...activeDateSet].sort(),
    });

    if (conflicts.length > 0) {
      totalConflictPairs += conflicts.length;
      conflictReports.push({
        supervisor: dir,
        conflicts,
        conflictingEventCount: conflictingEventIds.size,
        totalAssignments: regCount + intCount,
      });
    }
  }

  recaps.sort(
    (a, b) =>
      b.totalAssignments - a.totalAssignments ||
      b.totalHonor - a.totalHonor ||
      a.name.localeCompare(b.name, "id")
  );

  conflictReports.sort(
    (a, b) =>
      b.conflicts.length - a.conflicts.length ||
      a.supervisor.name.localeCompare(b.supervisor.name, "id")
  );

  const period = getDatasetDatePeriod(sessions);
  const dailySessionCounts = period.allDates.map((dateIso) => ({
    dateIso,
    sessionCount: dailySessionMap.get(dateIso)?.sessionCount ?? 0,
    assignmentCount: dailySessionMap.get(dateIso)?.assignmentCount ?? 0,
  }));

  const globalStats: GlobalDashboardStats = {
    totalSupervisors: recaps.length,
    totalValidSessions: sessions.length,
    totalAssignments,
    regularAssignments,
    internationalAssignments,
    totalHonorEstimate:
      regularAssignments * settings.regularHonor +
      internationalAssignments * settings.internationalHonor,
    supervisorsWithConflicts: conflictReports.length,
    totalConflictPairs,
    unfilledSessionsCount,
    unfilledSlotsCount,
    dateRangeStart: period.startDateIso,
    dateRangeEnd: period.endDateIso,
    totalPeriodDays: period.allDates.length,
    dailySessionCounts,
  };

  return { recaps, conflictReports, globalStats };
}
