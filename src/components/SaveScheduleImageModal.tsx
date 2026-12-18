"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  ImageDown,
  Moon,
  Sun,
  X,
} from "lucide-react";
import { formatDateHeaderId } from "@/lib/date-utils";
import {
  buildScheduleImageFilename,
  copyCalendarImageToClipboard,
  exportCalendarToImage,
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

  // Sync defaults each time modal opens so it automatically follows current view option!
  useEffect(() => {
    if (!open) return;
    queueMicrotask(() => {
      setScope(defaultScope);
      setOnlyActiveDays(filter.onlyActiveDays);
      setIncludeExternal(filter.showExternal);
      setShowPartners(filter.showPartners);
      setShowHonor(filter.showHonor);
      setCopied(false);
      setSavedNotice(false);
    });
  }, [
    open,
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

  // Render live canvas preview whenever options change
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
      // Clipboard API may be blocked in non-HTTPS contexts
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-schedule-modal-title"
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#10182b]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
              <ImageDown className="h-5 w-5" />
            </div>
            <div>
              <h3
                id="save-schedule-modal-title"
                className="text-base font-bold text-slate-900 dark:text-white"
              >
                Simpan Jadwal sebagai Gambar
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pilih rentang jadwal (mingguan atau keseluruhan), pratinjau
                hasilnya, lalu simpan ke perangkat Anda.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog simpan jadwal"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Step 1: Scope Picker (Keseluruhan vs Mingguan vs Kustom Aktif) */}
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              1. Pilih Cakupan Jadwal
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {/* Keseluruhan */}
              <button
                type="button"
                data-testid="save-scope-all"
                onClick={() => setScope({ kind: "all" })}
                className={cn(
                  "rounded-xl border p-3 text-left transition",
                  scope.kind === "all"
                    ? "border-blue-600 bg-blue-50/80 ring-2 ring-blue-600/20 dark:border-blue-500 dark:bg-blue-950/50"
                    : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    Keseluruhan UAS
                  </span>
                  <span className="rounded bg-blue-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-blue-800 dark:bg-blue-900/70 dark:text-blue-200">
                    {datasetDates.length} hari
                  </span>
                </div>
                <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {datasetDates.length > 0
                    ? `${formatDateHeaderId(datasetDates[0]).dayNum} ${formatDateHeaderId(datasetDates[0]).monthShort} – ${formatDateHeaderId(datasetDates[datasetDates.length - 1]).dayNum} ${formatDateHeaderId(datasetDates[datasetDates.length - 1]).monthShort}`
                    : "-"}
                </p>
              </button>

              {/* Mingguan Options */}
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
                      "rounded-xl border p-3 text-left transition",
                      active
                        ? "border-blue-600 bg-blue-50/80 ring-2 ring-blue-600/20 dark:border-blue-500 dark:bg-blue-950/50"
                        : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {wk.label} Saja
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {wk.dates.length} hari
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {sH.dayNum} {sH.monthShort} – {eH.dayNum} {eH.monthShort}
                    </p>
                  </button>
                );
              })}

              {/* Sesuai Filter Kustom Aktif (ditampilkan bila user memakai rentang kustom) */}
              {filter.rangeMode === "custom" && (
                <button
                  type="button"
                  data-testid="save-scope-current"
                  onClick={() => setScope({ kind: "current" })}
                  className={cn(
                    "rounded-xl border p-3 text-left transition",
                    scope.kind === "current"
                      ? "border-blue-600 bg-blue-50/80 ring-2 ring-blue-600/20 dark:border-blue-500 dark:bg-blue-950/50"
                      : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      Rentang Kustom Aktif
                    </span>
                    <span className="rounded bg-indigo-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-800 dark:bg-indigo-900/70 dark:text-indigo-200">
                      {currentVisibleDates.length} hari
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    Mengikuti rentang kustom di kalender
                  </p>
                </button>
              )}
            </div>
          </div>

          {/* Step 2: Options & Format */}
          <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 md:grid-cols-12 dark:border-slate-800 dark:bg-slate-900/50">
            <div className="space-y-2 md:col-span-7">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                2. Opsi Konten Gambar
              </p>
              <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={onlyActiveDays}
                    onChange={(e) => setOnlyActiveDays(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  />
                  Hanya hari ada jadwal mengawas
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={includeExternal}
                    onChange={(e) => setIncludeExternal(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  />
                  Sertakan kegiatan eksternal
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={showPartners}
                    onChange={(e) => setShowPartners(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  />
                  Tampilkan partner pengawas
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={showHonor}
                    onChange={(e) => setShowHonor(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  />
                  Tampilkan honor per jadwal
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-3 md:col-span-5 md:justify-end">
              <div>
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Format
                </p>
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs dark:border-slate-700 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => setFormat("png")}
                    className={cn(
                      "rounded-md px-2.5 py-1 font-semibold transition",
                      format === "png"
                        ? "bg-slate-900 text-white dark:bg-blue-600"
                        : "text-slate-600 dark:text-slate-300"
                    )}
                  >
                    PNG
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormat("jpeg")}
                    className={cn(
                      "rounded-md px-2.5 py-1 font-semibold transition",
                      format === "jpeg"
                        ? "bg-slate-900 text-white dark:bg-blue-600"
                        : "text-slate-600 dark:text-slate-300"
                    )}
                  >
                    JPG
                  </button>
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Tema Gambar
                </p>
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs dark:border-slate-700 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => setImageTheme("light")}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition",
                      imageTheme === "light"
                        ? "bg-slate-900 text-white dark:bg-blue-600"
                        : "text-slate-600 dark:text-slate-300"
                    )}
                  >
                    <Sun className="h-3.5 w-3.5" />
                    Terang
                  </button>
                  <button
                    type="button"
                    onClick={() => setImageTheme("dark")}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition",
                      imageTheme === "dark"
                        ? "bg-slate-900 text-white dark:bg-blue-600"
                        : "text-slate-600 dark:text-slate-300"
                    )}
                  >
                    <Moon className="h-3.5 w-3.5" />
                    Gelap
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Step 3: Live Preview */}
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                3. Pratinjau Hasil Gambar ({plan.scopeLabel})
              </p>
              <span
                data-testid="save-image-meta"
                className="font-mono text-[11px] text-slate-500 dark:text-slate-400"
              >
                {plan.dates.length} hari • {plan.examCountInScope} jadwal mengawas
                {plan.externalCountInScope > 0
                  ? ` + ${plan.externalCountInScope} eksternal`
                  : ""}
                {previewDims ? ` • ${previewDims.w}×${previewDims.h}px` : ""}
              </span>
            </div>

            {previewUrl ? (
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 p-2 dark:border-slate-800 dark:bg-slate-950">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl}
                  alt={`Pratinjau ${plan.scopeLabel} untuk ${supervisorName}`}
                  data-testid="save-image-preview"
                  className="mx-auto max-h-[380px] w-auto rounded-lg object-contain shadow-xs"
                />
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 px-6 py-10 text-center text-sm text-slate-500 dark:border-slate-700">
                Tidak ada tanggal pada opsi ini (coba matikan &ldquo;Hanya hari
                ada jadwal mengawas&rdquo;).
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900/60">
          <div className="min-w-0">
            <p className="truncate font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
              {fileName}
            </p>
            <p className="text-[11px] text-slate-500">
              Resolusi tinggi 2× HiDPI • Diproses langsung di browser
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={plan.dates.length === 0}
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-600" />
                  Tersalin!
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Salin Gambar
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="confirm-save-schedule-image"
              disabled={plan.dates.length === 0}
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-40"
            >
              {savedNotice ? (
                <>
                  <Check className="h-4 w-4" />
                  Gambar Tersimpan!
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  Simpan Gambar ({format.toUpperCase()})
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
