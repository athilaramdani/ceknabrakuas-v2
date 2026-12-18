"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Calendar as CalendarIcon,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  ImageDown,
  Moon,
  Printer,
  Sun,
  X,
} from "lucide-react";
import { formatDateHeaderId } from "@/lib/date-utils";
import {
  buildScheduleImageFilename,
  copyCalendarImageToClipboard,
  exportCalendarToImage,
  exportPersonalScheduleToCsv,
  exportPersonalScheduleToIcs,
  renderCalendarToCanvas,
  resolveScheduleImagePlan,
  type ScheduleImageFormat,
  type ScheduleImageScope,
  type ScheduleImageTheme,
} from "@/lib/exporters";
import type {
  CalendarEvent,
  CalendarFilterState,
  CalendarWeek,
  HonorSummary,
} from "@/lib/types";
import { cn } from "@/lib/utils";

interface SaveScheduleImageModalProps {
  open: boolean;
  onClose: () => void;
  supervisorName: string;
  supervisorNim: string | null;
  datasetDates: string[];
  weeks: CalendarWeek[];
  currentVisibleDates: string[];
  currentScopeLabel: string;
  allEvents: CalendarEvent[];
  activeExamDates: Set<string>;
  overallHonor: HonorSummary;
  filter: CalendarFilterState;
}

export function SaveScheduleImageModal({
  open,
  onClose,
  supervisorName,
  supervisorNim,
  datasetDates,
  weeks,
  currentVisibleDates,
  currentScopeLabel,
  allEvents,
  activeExamDates,
  overallHonor,
  filter,
}: SaveScheduleImageModalProps) {
  const defaultScope: ScheduleImageScope = useMemo(() => {
    if (filter.rangeMode === "week") {
      return { kind: "week", weekIndex: filter.selectedWeekIndex };
    }
    if (filter.rangeMode === "custom") {
      return { kind: "current" };
    }
    return { kind: "all" };
  }, [filter.rangeMode, filter.selectedWeekIndex]);

  const [scope, setScope] = useState<ScheduleImageScope>(defaultScope);
  const [onlyActiveDays, setOnlyActiveDays] = useState(filter.onlyActiveDays);
  const [includeExternal, setIncludeExternal] = useState(filter.showExternal);
  const [showPartners, setShowPartners] = useState(filter.showPartners);
  const [showHonor, setShowHonor] = useState(filter.showHonor);
  const [format, setFormat] = useState<ScheduleImageFormat>("png");
  const [imageTheme, setImageTheme] = useState<ScheduleImageTheme>("light");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewDims, setPreviewDims] = useState<{ w: number; h: number } | null>(
    null
  );
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // Sync defaults each time popup opens & lock body scroll while open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);

    queueMicrotask(() => {
      setScope(defaultScope);
      setOnlyActiveDays(filter.onlyActiveDays);
      setIncludeExternal(filter.showExternal);
      setShowPartners(filter.showPartners);
      setShowHonor(filter.showHonor);
      setCopied(false);
      setSavedNotice(false);
    });

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [
    open,
    onClose,
    defaultScope,
    filter.onlyActiveDays,
    filter.showExternal,
    filter.showPartners,
    filter.showHonor,
  ]);

  const plan = useMemo(
    () =>
      resolveScheduleImagePlan({
        scope,
        datasetDates,
        weeks,
        currentVisibleDates,
        currentScopeLabel,
        allEvents,
        activeExamDates,
        onlyActiveDays,
        includeExternal,
      }),
    [
      scope,
      datasetDates,
      weeks,
      currentVisibleDates,
      currentScopeLabel,
      allEvents,
      activeExamDates,
      onlyActiveDays,
      includeExternal,
    ]
  );

  const fileName = useMemo(
    () => buildScheduleImageFilename(supervisorName, plan.scopeSlug, format),
    [supervisorName, plan.scopeSlug, format]
  );

  // Render live HiDPI preview whenever any option changes
  useEffect(() => {
    if (!open) return;
    const canvas = renderCalendarToCanvas({
      supervisorName,
      supervisorNim,
      visibleDates: plan.dates,
      events: plan.events,
      overallHonor,
      showPartners,
      showHonor,
      scopeLabel: plan.scopeLabel,
      scopeSlug: plan.scopeSlug,
      format,
      theme: imageTheme,
    });

    if (!canvas) {
      queueMicrotask(() => {
        setPreviewUrl(null);
        setPreviewDims(null);
      });
      return;
    }

    const url = canvas.toDataURL("image/png");
    queueMicrotask(() => {
      setPreviewUrl(url);
      setPreviewDims({ w: canvas.width, h: canvas.height });
    });
  }, [
    open,
    supervisorName,
    supervisorNim,
    plan,
    overallHonor,
    showPartners,
    showHonor,
    format,
    imageTheme,
  ]);

  if (!open) return null;

  const handleDownload = () => {
    if (plan.dates.length === 0) return;
    const ok = exportCalendarToImage({
      supervisorName,
      supervisorNim,
      visibleDates: plan.dates,
      events: plan.events,
      overallHonor,
      showPartners,
      showHonor,
      scopeLabel: plan.scopeLabel,
      scopeSlug: plan.scopeSlug,
      format,
      theme: imageTheme,
    });
    if (ok) {
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    }
  };

  const handleCopy = async () => {
    if (plan.dates.length === 0) return;
    try {
      const ok = await copyCalendarImageToClipboard({
        supervisorName,
        supervisorNim,
        visibleDates: plan.dates,
        events: plan.events,
        overallHonor,
        showPartners,
        showHonor,
        scopeLabel: plan.scopeLabel,
        scopeSlug: plan.scopeSlug,
        theme: imageTheme,
      });
      if (ok) {
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      }
    } catch {
      // Clipboard API may be unavailable on non-HTTPS origins
    }
  };

  const formatLabel = format === "jpeg" ? "JPG" : "PNG";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-schedule-modal-title"
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 sm:p-8 lg:px-14 lg:py-7 backdrop-blur-md"
      onClick={onClose}
    >
      {/* Relative wrapper so the external X button sits cleanly OUTSIDE the popup box */}
      <div
        className="relative flex h-[min(88vh,820px)] w-full max-w-[1400px] flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* External Floating Close (X) Button outside the popup */}
        <button
          type="button"
          data-testid="close-save-modal-outside"
          onClick={onClose}
          aria-label="Tutup pop-up simpan jadwal"
          title="Tutup (Esc)"
          className="absolute -right-2.5 -top-3 z-20 flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-slate-900/95 text-white shadow-xl backdrop-blur-xs transition hover:scale-105 hover:border-red-400 hover:bg-red-600 focus:outline-none focus:ring-2 focus:ring-white lg:-right-13 lg:top-0"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Full Split Popup Container (No vertical scroll on desktop!) */}
        <div
          data-testid="save-schedule-popup-card"
          className="flex h-full w-full flex-col overflow-y-auto rounded-2xl border border-slate-200/90 bg-white shadow-2xl lg:flex-row lg:overflow-hidden dark:border-slate-700/80 dark:bg-[#0f172a]"
        >
          {/* LEFT PANEL: Options + Save Image + Export (Compact, zero-scroll on desktop) */}
          <div className="flex w-full shrink-0 flex-col justify-between gap-4 border-b border-slate-200 bg-white p-4 sm:p-5 lg:w-[375px] lg:border-b-0 lg:border-r xl:w-[395px] dark:border-slate-800 dark:bg-[#10182b]">
            <div className="space-y-4">
              {/* Popup Title */}
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
                  <ImageDown className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="save-schedule-modal-title"
                    className="truncate text-base font-extrabold tracking-tight text-slate-900 dark:text-white"
                  >
                    Simpan Jadwal &amp; Export
                  </h3>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {supervisorName}
                    {supervisorNim ? ` • ${supervisorNim}` : ""}
                  </p>
                </div>
              </div>

              {/* 1. Cakupan Jadwal */}
              <div>
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Cakupan Jadwal
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    data-testid="save-scope-all"
                    onClick={() => setScope({ kind: "all" })}
                    className={cn(
                      "rounded-xl border px-3 py-2 text-left transition",
                      scope.kind === "all"
                        ? "border-blue-600 bg-blue-50/90 ring-2 ring-blue-600/20 dark:border-blue-500 dark:bg-blue-950/60"
                        : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                    )}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-xs font-bold text-slate-900 dark:text-white">
                        Keseluruhan
                      </span>
                      <span className="shrink-0 rounded bg-blue-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-blue-800 dark:bg-blue-900/70 dark:text-blue-200">
                        {datasetDates.length}h
                      </span>
                    </div>
                    <p className="mt-0.5 truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      {datasetDates.length > 0
                        ? `${formatDateHeaderId(datasetDates[0]).dayNum} ${formatDateHeaderId(datasetDates[0]).monthShort}–${formatDateHeaderId(datasetDates[datasetDates.length - 1]).dayNum} ${formatDateHeaderId(datasetDates[datasetDates.length - 1]).monthShort}`
                        : "-"}
                    </p>
                  </button>

                  {weeks.map((wk) => {
                    const active =
                      scope.kind === "week" && scope.weekIndex === wk.index;
                    const sH = formatDateHeaderId(wk.startDateIso);
                    const eH = formatDateHeaderId(wk.endDateIso);
                    return (
                      <button
                        key={wk.mondayIso}
                        type="button"
                        data-testid={`save-scope-week-${wk.index}`}
                        onClick={() =>
                          setScope({ kind: "week", weekIndex: wk.index })
                        }
                        className={cn(
                          "rounded-xl border px-3 py-2 text-left transition",
                          active
                            ? "border-blue-600 bg-blue-50/90 ring-2 ring-blue-600/20 dark:border-blue-500 dark:bg-blue-950/60"
                            : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                        )}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate text-xs font-bold text-slate-900 dark:text-white">
                            {wk.label} Saja
                          </span>
                          <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {wk.dates.length}h
                          </span>
                        </div>
                        <p className="mt-0.5 truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                          {sH.dayNum} {sH.monthShort}–{eH.dayNum} {eH.monthShort}
                        </p>
                      </button>
                    );
                  })}

                  {filter.rangeMode === "custom" && (
                    <button
                      type="button"
                      data-testid="save-scope-current"
                      onClick={() => setScope({ kind: "current" })}
                      className={cn(
                        "rounded-xl border px-3 py-2 text-left transition",
                        scope.kind === "current"
                          ? "border-blue-600 bg-blue-50/90 ring-2 ring-blue-600/20 dark:border-blue-500 dark:bg-blue-950/60"
                          : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                      )}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-xs font-bold text-slate-900 dark:text-white">
                          Filter Kustom
                        </span>
                        <span className="shrink-0 rounded bg-indigo-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-800 dark:bg-indigo-900/70 dark:text-indigo-200">
                          {currentVisibleDates.length}h
                        </span>
                      </div>
                      <p className="mt-0.5 truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        Rentang aktif
                      </p>
                    </button>
                  )}
                </div>
              </div>

              {/* 2. Opsi Konten */}
              <div>
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Opsi Tampilan Gambar
                </p>
                <div className="grid grid-cols-1 gap-1.5 rounded-xl border border-slate-200 bg-slate-50/75 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-900/50">
                  <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={onlyActiveDays}
                      onChange={(e) => setOnlyActiveDays(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                    />
                    Hanya hari ada jadwal mengawas
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={includeExternal}
                      onChange={(e) => setIncludeExternal(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                    />
                    Sertakan kegiatan eksternal
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={showPartners}
                      onChange={(e) => setShowPartners(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                    />
                    Tampilkan partner pengawas
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={showHonor}
                      onChange={(e) => setShowHonor(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                    />
                    Tampilkan honor per jadwal
                  </label>
                </div>
              </div>

              {/* 3. Format & Tema (single compact row) */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Format
                  </p>
                  <div className="grid grid-cols-2 rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => setFormat("png")}
                      className={cn(
                        "rounded-md py-1 font-semibold transition",
                        format === "png"
                          ? "bg-slate-900 text-white shadow-xs dark:bg-blue-600"
                          : "text-slate-600 dark:text-slate-300"
                      )}
                    >
                      PNG
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormat("jpeg")}
                      className={cn(
                        "rounded-md py-1 font-semibold transition",
                        format === "jpeg"
                          ? "bg-slate-900 text-white shadow-xs dark:bg-blue-600"
                          : "text-slate-600 dark:text-slate-300"
                      )}
                    >
                      JPG
                    </button>
                  </div>
                </div>

                <div>
                  <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Tema Gambar
                  </p>
                  <div className="grid grid-cols-2 rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => setImageTheme("light")}
                      className={cn(
                        "inline-flex items-center justify-center gap-1 rounded-md py-1 font-semibold transition",
                        imageTheme === "light"
                          ? "bg-slate-900 text-white shadow-xs dark:bg-blue-600"
                          : "text-slate-600 dark:text-slate-300"
                      )}
                    >
                      <Sun className="h-3 w-3" />
                      Terang
                    </button>
                    <button
                      type="button"
                      onClick={() => setImageTheme("dark")}
                      className={cn(
                        "inline-flex items-center justify-center gap-1 rounded-md py-1 font-semibold transition",
                        imageTheme === "dark"
                          ? "bg-slate-900 text-white shadow-xs dark:bg-blue-600"
                          : "text-slate-600 dark:text-slate-300"
                      )}
                    >
                      <Moon className="h-3 w-3" />
                      Gelap
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Actions: Simpan Gambar + Export Format Lain */}
            <div className="space-y-2.5 border-t border-slate-200 pt-3.5 dark:border-slate-800">
              <div className="flex gap-2">
                <button
                  type="button"
                  data-testid="confirm-save-schedule-image"
                  disabled={plan.dates.length === 0}
                  onClick={handleDownload}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-40"
                >
                  {savedNotice ? (
                    <>
                      <Check className="h-4 w-4" />
                      Tersimpan!
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4" />
                      Simpan Gambar ({formatLabel})
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={plan.dates.length === 0}
                  onClick={() => void handleCopy()}
                  title="Salin gambar ke clipboard"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                  <span className="hidden sm:inline">
                    {copied ? "Disalin" : "Salin"}
                  </span>
                </button>
              </div>

              {/* Export Lainnya (mengikuti cakupan jadwal terpilih) */}
              <div>
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Export Format Lain ({plan.scopeLabel})
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    disabled={plan.events.length === 0}
                    onClick={() =>
                      exportPersonalScheduleToIcs(plan.events, supervisorName)
                    }
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:border-indigo-400 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-40 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-indigo-500 dark:hover:text-indigo-300"
                  >
                    <CalendarIcon className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                    .ics
                  </button>
                  <button
                    type="button"
                    disabled={plan.events.length === 0}
                    onClick={() =>
                      exportPersonalScheduleToCsv(plan.events, supervisorName)
                    }
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-40 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-emerald-500 dark:hover:text-emerald-300"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      setTimeout(() => window.print(), 120);
                    }}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:border-slate-400 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Printer className="h-3.5 w-3.5 text-slate-600 dark:text-slate-400" />
                    PDF
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT PANEL: Full-Height Live Preview Stage (Zero Scrolling!) */}
          <div className="flex min-h-[340px] min-w-0 flex-1 flex-col bg-slate-100/90 p-4 sm:p-5 dark:bg-[#070c18]">
            {/* Top Preview Status Strip */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white">
                  {plan.scopeLabel}
                </span>
                <span className="truncate font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {fileName}
                </span>
              </div>
              <span
                data-testid="save-image-meta"
                className="shrink-0 rounded-lg bg-white/90 px-2.5 py-1 font-mono text-[11px] font-medium text-slate-600 shadow-2xs dark:bg-slate-900/90 dark:text-slate-300"
              >
                {plan.dates.length} hari • {plan.examCountInScope} jadwal mengawas
                {plan.externalCountInScope > 0
                  ? ` + ${plan.externalCountInScope} eksternal`
                  : ""}
                {previewDims ? ` • ${previewDims.w}×${previewDims.h}px` : ""}
              </span>
            </div>

            {/* Full-Fill Image Stage */}
            <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-xl border border-slate-200/90 bg-white/75 p-3 shadow-inner dark:border-slate-800 dark:bg-slate-950/70">
              {previewUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={previewUrl}
                  alt={`Pratinjau ${plan.scopeLabel} untuk ${supervisorName}`}
                  data-testid="save-image-preview"
                  className="max-h-full max-w-full rounded-lg object-contain shadow-md"
                />
              ) : (
                <div className="px-6 text-center text-sm text-slate-500 dark:text-slate-400">
                  Tidak ada tanggal pada opsi ini. Matikan filter &ldquo;Hanya
                  hari ada jadwal mengawas&rdquo; untuk menampilkan hari kosong.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
