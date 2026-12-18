"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  CalendarPlus,
  ChevronDown,
  Download,
  FileSpreadsheet,
  Image as ImageIcon,
  ImageDown,
  Info,
  LayoutGrid,
  List,
  Printer,
  RotateCcw,
  UserSearch,
} from "lucide-react";
import {
  formatDateHeaderId,
  formatDateLongId,
  formatMinutesToHHMM,
  formatRupiah,
} from "@/lib/date-utils";
import {
  exportCalendarToPng,
  exportPersonalScheduleToCsv,
  exportPersonalScheduleToIcs,
} from "@/lib/exporters";
import {
  buildPersonalSchedule,
  calculateHonorSummary,
  computeVisibleCalendarDates,
} from "@/lib/schedule-engine";
import {
  DEFAULT_CALENDAR_FILTER,
  type AppSettings,
  type CalendarEvent,
  type CalendarFilterState,
  type CalendarWeek,
  type ExamSession,
  type ExternalActivity,
  type SupervisorRecap,
} from "@/lib/types";
import { EventDetailModal } from "@/components/EventDetailModal";
import { InteractiveCalendar } from "@/components/InteractiveCalendar";
import { SaveScheduleImageModal } from "@/components/SaveScheduleImageModal";
import { SupervisorCombobox } from "@/components/SupervisorCombobox";
import { cn } from "@/lib/utils";

interface MyScheduleViewProps {
  sessions: ExamSession[];
  datasetDates: string[];
  weeks: CalendarWeek[];
  recaps: SupervisorRecap[];
  selectedSupervisorId: string;
  onSelectSupervisor: (id: string) => void;
  externalActivities: ExternalActivity[];
  settings: AppSettings;
  filter: CalendarFilterState;
  onFilterChange: (next: CalendarFilterState) => void;
  onNavigateExternal: () => void;
}

export function MyScheduleView({
  sessions,
  datasetDates,
  weeks,
  recaps,
  selectedSupervisorId,
  onSelectSupervisor,
  externalActivities,
  settings,
  filter,
  onFilterChange,
  onNavigateExternal,
}: MyScheduleViewProps) {
  const [viewMode, setViewMode] = useState<"grid" | "agenda">("grid");
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [saveImageOpen, setSaveImageOpen] = useState(false);

  const selectedSupervisor = useMemo(
    () => recaps.find((r) => r.id === selectedSupervisorId) ?? null,
    [recaps, selectedSupervisorId]
  );

  const personalWithExternalAll = useMemo(() => {
    if (!selectedSupervisorId) return null;
    return buildPersonalSchedule(
      sessions,
      selectedSupervisorId,
      externalActivities,
      settings,
      true
    );
  }, [sessions, selectedSupervisorId, externalActivities, settings]);

  const personal = useMemo(() => {
    if (!selectedSupervisorId) return null;
    if (filter.showExternal) return personalWithExternalAll;
    return buildPersonalSchedule(
      sessions,
      selectedSupervisorId,
      externalActivities,
      settings,
      false
    );
  }, [
    sessions,
    selectedSupervisorId,
    externalActivities,
    settings,
    filter.showExternal,
    personalWithExternalAll,
  ]);

  const externalDateSet = useMemo(
    () => new Set(externalActivities.map((e) => e.dateIso)),
    [externalActivities]
  );

  const { visibleDates, outOfPeriodExternalDates } = useMemo(() => {
    return computeVisibleCalendarDates({
      datasetDates,
      weeks,
      filter,
      activeExamDates: personal?.activeExamDates ?? new Set(),
      externalDates: externalDateSet,
    });
  }, [datasetDates, weeks, filter, personal, externalDateSet]);

  const visibleDateSet = useMemo(() => new Set(visibleDates), [visibleDates]);

  const filteredViewEvents = useMemo(() => {
    if (!personal) return [];
    return personal.allEvents.filter((ev) => visibleDateSet.has(ev.dateIso));
  }, [personal, visibleDateSet]);

  // Separate filtered honor calculation (NEVER replaces overall honor!)
  const isDateFiltered =
    filter.rangeMode !== "all" || filter.onlyActiveDays;

  const filteredViewHonor = useMemo(() => {
    if (!personal) return null;
    const examEventsInView = filteredViewEvents.filter((e) => e.kind === "exam");
    return calculateHonorSummary(examEventsInView, settings, 0);
  }, [personal, filteredViewEvents, settings]);

  const currentScopeLabel = useMemo(() => {
    if (filter.rangeMode === "all") return "Seluruh Periode UAS";
    if (filter.rangeMode === "week") {
      const wk = weeks[filter.selectedWeekIndex];
      return wk ? wk.label : "Mingguan";
    }
    return "Rentang Kustom";
  }, [filter.rangeMode, filter.selectedWeekIndex, weeks]);

  const handleResetFilter = () => {
    onFilterChange({
      ...DEFAULT_CALENDAR_FILTER,
      customStartDate: datasetDates[0] || "",
      customEndDate: datasetDates[datasetDates.length - 1] || "",
    });
  };

  return (
    <div className="space-y-5">
      {/* Top Selector & Export Actions */}
      <div className="no-print flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-[#10182b]">
        <div className="w-full sm:max-w-md">
          <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Pilih Pengawas (Nama atau NIM)
          </label>
          <SupervisorCombobox
            recaps={recaps}
            selectedId={selectedSupervisorId}
            onSelect={onSelectSupervisor}
          />
        </div>

        {selectedSupervisor && personal && (
          <div className="flex flex-wrap items-center gap-2 self-end sm:self-center">
            <button
              type="button"
              onClick={onNavigateExternal}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-violet-400 hover:text-violet-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-violet-500 dark:hover:text-violet-300"
            >
              <CalendarPlus className="h-4 w-4" />
              Kegiatan Eksternal ({externalActivities.length})
            </button>

            <button
              type="button"
              data-testid="open-save-schedule-btn"
              onClick={() => setSaveImageOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700"
            >
              <ImageDown className="h-4 w-4" />
              Simpan Jadwal
            </button>

            {/* Export Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setExportOpen((p) => !p)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-blue-400 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500 dark:hover:text-blue-300"
              >
                <Download className="h-4 w-4" />
                Export Lainnya
                <ChevronDown className="h-3.5 w-3.5" />
              </button>

              {exportOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setExportOpen(false)}
                  />
                  <div className="absolute right-0 z-50 mt-2 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl dark:border-slate-700 dark:bg-[#10182b]">
                    <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Gambar Kalender (PNG)
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setExportOpen(false);
                        setSaveImageOpen(true);
                      }}
                      className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/70"
                    >
                      <ImageIcon className="h-4 w-4 text-blue-600" />
                      Pratinjau &amp; Simpan Gambar (Opsi Lengkap)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        exportCalendarToPng({
                          supervisorName: selectedSupervisor.name,
                          supervisorNim: selectedSupervisor.nim,
                          visibleDates,
                          events: filteredViewEvents,
                          overallHonor: personal.overallHonor,
                          showPartners: filter.showPartners,
                          showHonor: filter.showHonor,
                          scopeLabel: currentScopeLabel,
                          scopeSlug: currentScopeLabel,
                        });
                        setExportOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/70"
                    >
                      <ImageIcon className="h-4 w-4 text-teal-600" />
                      Simpan Cepat PNG ({currentScopeLabel})
                    </button>

                    <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                    <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Kalender &amp; Dokumen (Asia/Jakarta)
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        exportPersonalScheduleToIcs(
                          isDateFiltered ? filteredViewEvents : personal.allEvents,
                          selectedSupervisor.name
                        );
                        setExportOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/70"
                    >
                      <CalendarIcon className="h-4 w-4 text-indigo-600" />
                      Export .ics ({isDateFiltered ? "Filter Aktif" : "Semua Jadwal"})
                    </button>
                    {isDateFiltered && (
                      <button
                        type="button"
                        onClick={() => {
                          exportPersonalScheduleToIcs(
                            personal.allEvents,
                            selectedSupervisor.name
                          );
                          setExportOpen(false);
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/70"
                      >
                        <CalendarIcon className="h-4 w-4 text-indigo-400" />
                        Export .ics (Seluruh Periode UAS)
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        exportPersonalScheduleToCsv(
                          isDateFiltered ? filteredViewEvents : personal.allEvents,
                          selectedSupervisor.name
                        );
                        setExportOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/70"
                    >
                      <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                      Export Jadwal Personal (.csv)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExportOpen(false);
                        setTimeout(() => window.print(), 100);
                      }}
                      className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/70"
                    >
                      <Printer className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                      Cetak / Simpan PDF
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Empty prompt if no supervisor selected yet */}
      {!selectedSupervisor || !personal ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-[#10182b]">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-950/70 dark:text-blue-400">
            <UserSearch className="h-7 w-7" />
          </div>
          <h3 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
            Pilih Nama atau NIM Pengawas
          </h3>
          <p className="mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
            Gunakan kotak pencarian di atas untuk menampilkan kalender dinamis
            multi-minggu, pengecekan bentrok otomatis, dan rincian honor Anda.
          </p>
        </div>
      ) : (
        <>
          {/* Print Header (only visible when printing PDF) */}
          <div className="hidden print:block pb-3 border-b border-slate-300">
            <h1 className="text-xl font-bold">
              Jadwal Pengawas UAS — {selectedSupervisor.name}
              {selectedSupervisor.nim ? ` (${selectedSupervisor.nim})` : ""}
            </h1>
            <p className="text-xs text-slate-600">
              Total: {personal.overallHonor.totalAssignments} penugasan (
              {personal.overallHonor.regularCount} Reguler,{" "}
              {personal.overallHonor.internationalCount} INT) • Estimasi Total Honor:{" "}
              {formatRupiah(personal.overallHonor.totalHonor)} • Created by Athila
              Ramdani Saputra
            </p>
          </div>

          {/* Personal Honor Summary Strip (ALWAYS total overall, never mutated by filter!) */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#10182b]">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Total Mengawas
              </p>
              <p className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
                {personal.overallHonor.totalAssignments}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Seluruh periode UAS
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#10182b]">
              <p className="text-[11px] font-bold uppercase tracking-wide text-blue-600 dark:text-blue-400">
                Kelas Reguler
              </p>
              <p className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
                {personal.overallHonor.regularCount}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                × {formatRupiah(settings.regularHonor)} ={" "}
                <strong className="text-slate-700 dark:text-slate-300">
                  {formatRupiah(personal.overallHonor.regularHonor)}
                </strong>
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#10182b]">
              <p className="text-[11px] font-bold uppercase tracking-wide text-teal-600 dark:text-teal-400">
                Kelas INT
              </p>
              <p className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
                {personal.overallHonor.internationalCount}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                × {formatRupiah(settings.internationalHonor)} ={" "}
                <strong className="text-slate-700 dark:text-slate-300">
                  {formatRupiah(personal.overallHonor.internationalHonor)}
                </strong>
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30">
              <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                Estimasi Total Honor
              </p>
              <p
                data-testid="personal-total-honor"
                className="mt-1 font-mono text-xl font-extrabold text-emerald-800 sm:text-2xl dark:text-emerald-300"
              >
                {formatRupiah(personal.overallHonor.totalHonor)}
              </p>
              <p className="mt-0.5 text-[10px] text-emerald-700/80 dark:text-emerald-400/80">
                Estimasi penugasan tercatat
              </p>
            </div>

            <div
              className={cn(
                "col-span-2 rounded-2xl border p-4 lg:col-span-1",
                personal.conflicts.length > 0
                  ? "border-red-300 bg-red-50/80 dark:border-red-900/70 dark:bg-red-950/40"
                  : "border-slate-200 bg-white dark:border-slate-800 dark:bg-[#10182b]"
              )}
            >
              <p
                className={cn(
                  "text-[11px] font-bold uppercase tracking-wide",
                  personal.conflicts.length > 0
                    ? "text-red-700 dark:text-red-400"
                    : "text-slate-500"
                )}
              >
                Jadwal Bentrok
              </p>
              <p
                data-testid="personal-conflict-count"
                className={cn(
                  "mt-1 font-mono text-2xl font-extrabold",
                  personal.conflicts.length > 0
                    ? "text-red-600 dark:text-red-400"
                    : "text-emerald-600 dark:text-emerald-400"
                )}
              >
                {personal.conflicts.length}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {personal.conflicts.length > 0
                  ? "Perlu penyesuaian segera"
                  : "Semua jadwal aman"}
              </p>
            </div>
          </div>

          {/* Separate labeled honor indicator when a date filter is active */}
          {isDateFiltered && filteredViewHonor && (
            <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-2 text-xs text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-200">
              <span>
                <strong>Filter tampilan aktif ({currentScopeLabel}):</strong>{" "}
                Menampilkan{" "}
                <strong className="font-mono">
                  {filteredViewHonor.totalAssignments}
                </strong>{" "}
                penugasan dengan estimasi honor filter{" "}
                <strong className="font-mono">
                  {formatRupiah(filteredViewHonor.totalHonor)}
                </strong>{" "}
                (total keseluruhan di atas tetap{" "}
                <strong className="font-mono">
                  {formatRupiah(personal.overallHonor.totalHonor)}
                </strong>
                ).
              </span>
              <button
                type="button"
                onClick={handleResetFilter}
                className="font-bold text-blue-700 hover:underline dark:text-blue-300"
              >
                Tampilkan Semua
              </button>
            </div>
          )}

          {/* Conflict Detail Alert Panel */}
          {personal.conflicts.length > 0 && (
            <div
              data-testid="personal-conflict-panel"
              className="rounded-2xl border border-red-300 bg-red-50/90 p-4 dark:border-red-900/70 dark:bg-red-950/35"
            >
              <div className="flex items-center gap-2 text-sm font-bold text-red-800 dark:text-red-200">
                <AlertTriangle className="h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
                Terdeteksi {personal.conflicts.length} Bentrok Jadwal untuk{" "}
                {selectedSupervisor.name}
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {personal.conflicts.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl border border-red-200 bg-white/95 p-3 text-xs dark:border-red-900/60 dark:bg-slate-900/80"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-red-700 dark:text-red-300">
                        {formatDateLongId(c.dateIso)}
                      </span>
                      <span className="rounded-full bg-red-100 px-2 py-0.5 font-mono text-[10px] font-bold text-red-700 dark:bg-red-900/70 dark:text-red-200">
                        Tumpang tindih {formatMinutesToHHMM(c.overlapStartMinutes)}–
                        {formatMinutesToHHMM(c.overlapEndMinutes)} ({c.overlapMinutes} mnt)
                      </span>
                    </div>
                    <div className="mt-2 space-y-1.5">
                      <div className="rounded-lg bg-red-50/70 px-2.5 py-1.5 dark:bg-red-950/40">
                        <p className="font-bold text-slate-900 dark:text-white">
                          {c.eventA.title}
                        </p>
                        <p className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                          {c.eventA.startTime}–{c.eventA.endTime} WIB •{" "}
                          {c.eventA.room} • {c.eventA.className}
                        </p>
                      </div>
                      <div className="rounded-lg bg-red-50/70 px-2.5 py-1.5 dark:bg-red-950/40">
                        <p className="font-bold text-slate-900 dark:text-white">
                          {c.eventB.title}
                        </p>
                        <p className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                          {c.eventB.startTime}–{c.eventB.endTime} WIB •{" "}
                          {c.eventB.room} • {c.eventB.className}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Out-of-period external activity banner (does NOT silently alter UAS range!) */}
          {filter.showExternal && outOfPeriodExternalDates.length > 0 && (
            <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-200 bg-violet-50/80 px-4 py-2.5 text-xs text-violet-900 dark:border-violet-900/60 dark:bg-violet-950/30 dark:text-violet-200">
              <div className="flex items-center gap-2">
                <Info className="h-4 w-4 shrink-0 text-violet-600 dark:text-violet-400" />
                <span>
                  Ada kegiatan eksternal di luar rentang periode UAS (
                  {outOfPeriodExternalDates
                    .map((d) => formatDateHeaderId(d).fullLabel)
                    .join(", ")}
                  ). Periode UAS tidak diubah otomatis.
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  onFilterChange({
                    ...filter,
                    rangeMode: "all",
                    includeOutOfRangeExternal: !filter.includeOutOfRangeExternal,
                  })
                }
                className="rounded-lg bg-violet-600 px-3 py-1.5 font-semibold text-white transition hover:bg-violet-700"
              >
                {filter.includeOutOfRangeExternal
                  ? "Kembalikan ke Periode UAS"
                  : "Perluas Rentang Kalender"}
              </button>
            </div>
          )}

          {/* Calendar Control Toolbar */}
          <div className="no-print space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#10182b]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Date Range Mode Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onFilterChange({ ...filter, rangeMode: "all" })
                  }
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                    filter.rangeMode === "all"
                      ? "bg-slate-900 text-white dark:bg-blue-600"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  )}
                >
                  Seluruh Periode UAS ({datasetDates.length} hari)
                </button>

                {weeks.map((wk) => {
                  const startH = formatDateHeaderId(wk.startDateIso);
                  const endH = formatDateHeaderId(wk.endDateIso);
                  const active =
                    filter.rangeMode === "week" &&
                    filter.selectedWeekIndex === wk.index;
                  return (
                    <button
                      key={wk.mondayIso}
                      type="button"
                      onClick={() =>
                        onFilterChange({
                          ...filter,
                          rangeMode: "week",
                          selectedWeekIndex: wk.index,
                        })
                      }
                      className={cn(
                        "rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                        active
                          ? "bg-slate-900 text-white dark:bg-blue-600"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                      )}
                    >
                      {wk.label} ({startH.dayNum} {startH.monthShort}–{endH.dayNum}{" "}
                      {endH.monthShort})
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() =>
                    onFilterChange({
                      ...filter,
                      rangeMode: "custom",
                      customStartDate:
                        filter.customStartDate || datasetDates[0] || "",
                      customEndDate:
                        filter.customEndDate ||
                        datasetDates[datasetDates.length - 1] ||
                        "",
                    })
                  }
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                    filter.rangeMode === "custom"
                      ? "bg-slate-900 text-white dark:bg-blue-600"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  )}
                >
                  Rentang Kustom
                </button>
              </div>

              {/* View Mode Switch + Reset */}
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => setViewMode("grid")}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition",
                      viewMode === "grid"
                        ? "bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white"
                        : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
                    )}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    Kalender
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("agenda")}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition",
                      viewMode === "agenda"
                        ? "bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white"
                        : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
                    )}
                  >
                    <List className="h-3.5 w-3.5" />
                    Agenda
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleResetFilter}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Filter
                </button>
              </div>
            </div>

            {/* Custom Date Range Pickers */}
            {filter.rangeMode === "custom" && (
              <div className="flex flex-wrap items-center gap-3 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs dark:bg-slate-900/70">
                <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300">
                  Dari:
                  <input
                    type="date"
                    value={filter.customStartDate}
                    onChange={(e) =>
                      onFilterChange({
                        ...filter,
                        customStartDate: e.target.value,
                      })
                    }
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-mono text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </label>
                <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300">
                  Sampai:
                  <input
                    type="date"
                    value={filter.customEndDate}
                    onChange={(e) =>
                      onFilterChange({
                        ...filter,
                        customEndDate: e.target.value,
                      })
                    }
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-mono text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </label>
              </div>
            )}

            {/* Checkboxes Row */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
              <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={filter.onlyActiveDays}
                  onChange={(e) =>
                    onFilterChange({
                      ...filter,
                      onlyActiveDays: e.target.checked,
                    })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                Hanya hari dengan jadwal mengawas
              </label>

              <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={filter.showExternal}
                  onChange={(e) =>
                    onFilterChange({
                      ...filter,
                      showExternal: e.target.checked,
                    })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                Tampilkan kegiatan eksternal
              </label>

              <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={filter.showPartners}
                  onChange={(e) =>
                    onFilterChange({
                      ...filter,
                      showPartners: e.target.checked,
                    })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                Tampilkan partner pengawas
              </label>

              <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={filter.showHonor}
                  onChange={(e) =>
                    onFilterChange({
                      ...filter,
                      showHonor: e.target.checked,
                    })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                Tampilkan honor per jadwal
              </label>
            </div>
          </div>

          {/* Interactive Multi-Week Calendar */}
          <InteractiveCalendar
            visibleDates={visibleDates}
            events={personal.allEvents}
            showPartners={filter.showPartners}
            showHonor={filter.showHonor}
            viewMode={viewMode}
            onEventClick={setSelectedEvent}
          />

          <EventDetailModal
            event={selectedEvent}
            conflicts={personal.conflicts}
            onClose={() => setSelectedEvent(null)}
          />

          <SaveScheduleImageModal
            open={saveImageOpen}
            onClose={() => setSaveImageOpen(false)}
            supervisorName={selectedSupervisor.name}
            supervisorNim={selectedSupervisor.nim}
            datasetDates={datasetDates}
            weeks={weeks}
            currentVisibleDates={visibleDates}
            currentScopeLabel={currentScopeLabel}
            allEvents={personalWithExternalAll?.allEvents ?? personal.allEvents}
            activeExamDates={personal.activeExamDates}
            overallHonor={personal.overallHonor}
            filter={filter}
          />
        </>
      )}
    </div>
  );
}
