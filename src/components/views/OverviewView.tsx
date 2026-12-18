"use client";

import React from "react";
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  FileCheck2,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";
import {
  formatDateHeaderId,
  formatDateRangeLabelId,
  formatRupiah,
} from "@/lib/date-utils";
import type {
  AppSettings,
  GlobalDashboardStats,
  ParsedDataset,
  SupervisorRecap,
} from "@/lib/types";
import { SupervisorCombobox } from "@/components/SupervisorCombobox";
import { cn } from "@/lib/utils";

interface OverviewViewProps {
  dataset: ParsedDataset;
  stats: GlobalDashboardStats;
  recaps: SupervisorRecap[];
  settings: AppSettings;
  selectedSupervisorId: string;
  onSelectSupervisor: (id: string) => void;
  onNavigate: (
    tab:
      | "overview"
      | "schedule"
      | "conflicts"
      | "external"
      | "recap"
      | "settings"
  ) => void;
}

export function OverviewView({
  dataset,
  stats,
  recaps,
  settings,
  selectedSupervisorId,
  onSelectSupervisor,
  onNavigate,
}: OverviewViewProps) {
  const maxDailySessions = Math.max(
    1,
    ...stats.dailySessionCounts.map((d) => d.sessionCount)
  );

  const topSupervisors = recaps.slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Quick Personal Schedule Lookup Hero Strip */}
      <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-[#0b162c] via-[#102142] to-[#173061] p-5 text-white shadow-sm sm:p-6 dark:border-slate-800">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-blue-200">
              <CalendarDays className="h-3.5 w-3.5" />
              {stats.dateRangeStart && stats.dateRangeEnd
                ? `Periode UAS: ${formatDateRangeLabelId(stats.dateRangeStart, stats.dateRangeEnd)} (${stats.totalPeriodDays} hari)`
                : "Periode UAS"}
            </div>
            <h2 className="mt-2.5 text-xl font-bold tracking-tight sm:text-2xl">
              Cek Jadwal &amp; Potensi Bentrok Pengawas
            </h2>
            <p className="mt-1 text-sm text-slate-300">
              Cari nama atau NIM Anda untuk langsung melihat kalender multi-minggu,
              partner ruangan, deteksi bentrok, dan estimasi honor.
            </p>
          </div>

          <div className="w-full max-w-md space-y-2.5">
            <SupervisorCombobox
              recaps={recaps}
              selectedId={selectedSupervisorId}
              onSelect={(id) => {
                onSelectSupervisor(id);
                if (id) onNavigate("schedule");
              }}
              placeholder="Ketik nama atau NIM untuk buka Jadwal Saya..."
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
              <span>
                File aktif:{" "}
                <strong className="font-mono text-white">
                  {dataset.fileName}
                </strong>
              </span>
              {selectedSupervisorId && (
                <button
                  type="button"
                  onClick={() => onNavigate("schedule")}
                  className="inline-flex items-center gap-1 font-semibold text-blue-300 hover:text-white"
                >
                  Buka Kalender Saya <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Total Pengawas Aktif"
          value={stats.totalSupervisors.toLocaleString("id-ID")}
          sub={`${stats.totalAssignments.toLocaleString("id-ID")} total penugasan individu`}
          icon={<Users className="h-5 w-5" />}
          tone="blue"
        />
        <KpiCard
          label="Sesi Ujian Valid"
          value={stats.totalValidSessions.toLocaleString("id-ID")}
          sub={`Reguler ${stats.regularAssignments} • INT ${stats.internationalAssignments} slot`}
          icon={<ClipboardList className="h-5 w-5" />}
          tone="slate"
        />
        <KpiCard
          label="Estimasi Honor Global"
          value={formatRupiah(stats.totalHonorEstimate)}
          sub={`Reg ${formatRupiah(settings.regularHonor)} • INT ${formatRupiah(settings.internationalHonor)}`}
          icon={<Wallet className="h-5 w-5" />}
          tone="teal"
          monoValue
        />
        <KpiCard
          label="Pengawas Bentrok"
          value={stats.supervisorsWithConflicts.toLocaleString("id-ID")}
          sub={
            stats.supervisorsWithConflicts > 0
              ? `${stats.totalConflictPairs} pasangan jadwal tumpang tindih`
              : "Tidak ada jadwal mengawas bentrok"
          }
          icon={
            stats.supervisorsWithConflicts > 0 ? (
              <AlertTriangle className="h-5 w-5" />
            ) : (
              <CheckCircle2 className="h-5 w-5" />
            )
          }
          tone={stats.supervisorsWithConflicts > 0 ? "red" : "emerald"}
          actionLabel={
            stats.supervisorsWithConflicts > 0 ? "Lihat detail" : undefined
          }
          onAction={
            stats.supervisorsWithConflicts > 0
              ? () => onNavigate("conflicts")
              : undefined
          }
        />
      </div>

      {/* Secondary Row: Daily Distribution Chart + Unfilled Slots / Diagnostics */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Daily Exam Sessions Across Full Period (including empty days!) */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-2 dark:border-slate-800 dark:bg-[#10182b]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Distribusi Sesi Ujian per Tanggal
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Menampilkan seluruh tanggal dalam periode UAS secara berurutan,
                termasuk tanggal kosong tanpa ujian.
              </p>
            </div>
            <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {stats.totalPeriodDays} hari
            </span>
          </div>

          <div className="mt-5 space-y-2.5">
            {stats.dailySessionCounts.map((day) => {
              const hdr = formatDateHeaderId(day.dateIso);
              const pct =
                day.sessionCount > 0
                  ? Math.max(4, Math.round((day.sessionCount / maxDailySessions) * 100))
                  : 0;
              return (
                <div
                  key={day.dateIso}
                  className="grid grid-cols-[120px_1fr_92px] items-center gap-3 text-xs sm:grid-cols-[150px_1fr_115px]"
                >
                  <div className="truncate font-medium text-slate-700 dark:text-slate-300">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {hdr.dayShort}
                    </span>
                    , {hdr.dayNum} {hdr.monthShort}
                  </div>
                  <div className="h-6 overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-800/80">
                    {day.sessionCount > 0 ? (
                      <div
                        className="flex h-full items-center rounded-lg bg-blue-600 px-2 text-[10px] font-bold text-white transition-all dark:bg-blue-500"
                        style={{ width: `${pct}%` }}
                      >
                        {pct > 18 ? `${day.sessionCount}` : ""}
                      </div>
                    ) : (
                      <div className="flex h-full items-center px-2.5 text-[11px] italic text-slate-400">
                        Tidak ada ujian
                      </div>
                    )}
                  </div>
                  <div className="text-right font-mono text-slate-600 tabular-nums dark:text-slate-400">
                    {day.sessionCount} sesi
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: Unfilled Slots, Top Supervisors & Parsing Info */}
        <div className="space-y-5">
          {/* Unfilled Slots + Diagnostics */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#10182b]">
            <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Kesehatan Data &amp; Privasi
            </h3>
            <div className="mt-3.5 space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">
                  Slot pengawas belum terisi
                </span>
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 font-mono text-xs font-bold",
                    stats.unfilledSlotsCount > 0
                      ? "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                      : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                  )}
                >
                  {stats.unfilledSlotsCount} slot ({stats.unfilledSessionsCount} ruang)
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">
                  Header terdeteksi
                </span>
                <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                  Baris #{dataset.headerRowIndex}
                  {dataset.sourceSheet ? ` • ${dataset.sourceSheet}` : ""}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">
                  Baris tersembunyi Excel
                </span>
                <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                  {dataset.diagnostics.hiddenRowsCount}{" "}
                  {dataset.diagnostics.hiddenRowsCount > 0
                    ? settings.excludeHiddenRows
                      ? "(diabaikan)"
                      : "(disertakan)"
                    : ""}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">
                  Duplikat identik
                </span>
                <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                  {dataset.diagnostics.exactDuplicateRowsCount}
                </span>
              </div>
              <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>
                  {dataset.diagnostics.skippedSensitiveColumns.length > 0
                    ? `${dataset.diagnostics.skippedSensitiveColumns.length} kolom sensitif (HP/Rekening) otomatis dibuang saat parsing.`
                    : "Pemrosesan 100% lokal di browser tanpa menyimpan data pribadi ke server."}
                </span>
              </div>
            </div>
          </div>

          {/* Top 5 Supervisors */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#10182b]">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Penugasan Terbanyak
              </h3>
              <button
                type="button"
                onClick={() => onNavigate("recap")}
                className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
              >
                Lihat Semua
              </button>
            </div>
            <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
              {topSupervisors.map((sup, idx) => (
                <li key={sup.id} className="py-2.5 first:pt-1 last:pb-0">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectSupervisor(sup.id);
                      onNavigate("schedule");
                    }}
                    className="group flex w-full items-center justify-between gap-2 text-left"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 font-mono text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900 group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400">
                          {sup.name}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500">
                          {sup.totalAssignments}x ({sup.regularCount} Reg
                          {sup.internationalCount > 0
                            ? `, ${sup.internationalCount} INT`
                            : ""}
                          )
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      {formatRupiah(sup.totalHonor)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Note distinguishing exam sessions vs individual assignments */}
      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
        <FileCheck2 className="h-4 w-4 shrink-0" />
        <span>
          Catatan: Jumlah <strong>Sesi Ujian Valid</strong> ({stats.totalValidSessions})
          berbeda dengan <strong>Total Penugasan Individu</strong> ({stats.totalAssignments})
          karena satu sesi ruangan dapat dijaga hingga 3 pengawas. Nominal honor merupakan
          estimasi berdasarkan penugasan tercatat.
        </span>
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  icon,
  tone,
  monoValue = false,
  actionLabel,
  onAction,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
  tone: "blue" | "slate" | "teal" | "red" | "emerald";
  monoValue?: boolean;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const iconBg: Record<typeof tone, string> = {
    blue: "bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-400",
    slate: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
    teal: "bg-teal-50 text-teal-700 dark:bg-teal-950/70 dark:text-teal-400",
    red: "bg-red-50 text-red-700 dark:bg-red-950/70 dark:text-red-400",
    emerald:
      "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-400",
  };

  return (
    <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#10182b]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            {label}
          </p>
          <p
            className={cn(
              "mt-2 text-2xl font-extrabold tracking-tight text-slate-900 tabular-nums dark:text-white",
              monoValue && "font-mono text-xl sm:text-2xl",
              tone === "red" && "text-red-600 dark:text-red-400"
            )}
          >
            {value}
          </p>
        </div>
        <div className={cn("rounded-xl p-2.5", iconBg[tone])}>{icon}</div>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <span className="truncate">{sub}</span>
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="shrink-0 font-semibold text-red-600 hover:underline dark:text-red-400"
          >
            {actionLabel} →
          </button>
        )}
      </div>
    </div>
  );
}
