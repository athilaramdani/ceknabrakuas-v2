"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Search,
} from "lucide-react";
import { formatDateLongId, formatMinutesToHHMM } from "@/lib/date-utils";
import type {
  ConflictPair,
  SupervisorConflictReport,
} from "@/lib/types";

interface ConflictsViewProps {
  conflictReports: SupervisorConflictReport[];
  personalExternalConflicts: ConflictPair[];
  selectedSupervisorName: string | null;
  onOpenSupervisorCalendar: (supervisorId: string) => void;
}

export function ConflictsView({
  conflictReports,
  personalExternalConflicts,
  selectedSupervisorName,
  onOpenSupervisorCalendar,
}: ConflictsViewProps) {
  const [query, setQuery] = useState("");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(
    () => new Set(conflictReports.slice(0, 5).map((r) => r.supervisor.id))
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return conflictReports;
    return conflictReports.filter(
      (r) =>
        r.supervisor.name.toLowerCase().includes(q) ||
        (r.supervisor.nim && r.supervisor.nim.toLowerCase().includes(q)) ||
        r.conflicts.some(
          (c) =>
            c.eventA.title.toLowerCase().includes(q) ||
            c.eventB.title.toLowerCase().includes(q) ||
            c.eventA.room.toLowerCase().includes(q) ||
            c.eventB.room.toLowerCase().includes(q)
        )
    );
  }, [conflictReports, query]);

  const totalPairs = useMemo(
    () => conflictReports.reduce((acc, r) => acc + r.conflicts.length, 0),
    [conflictReports]
  );

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="space-y-5">
      {/* Header Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-red-200 bg-red-50/70 p-4 dark:border-red-900/60 dark:bg-red-950/35">
          <p className="text-xs font-bold uppercase tracking-wide text-red-700 dark:text-red-400">
            Pengawas Bentrok (Global)
          </p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-red-700 dark:text-red-300">
            {conflictReports.length}
          </p>
          <p className="mt-0.5 text-xs text-red-700/80 dark:text-red-400/80">
            Dicek serentak untuk seluruh pengawas
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#10182b]">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Total Pasangan Bentrok
          </p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
            {totalPairs}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Logika ketat: startA &lt; endB &amp;&amp; startB &lt; endA
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#10182b]">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Bentrok Kegiatan Eksternal
          </p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-violet-700 dark:text-violet-400">
            {personalExternalConflicts.length}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {selectedSupervisorName
              ? `Aktif untuk ${selectedSupervisorName}`
              : "Pilih pengawas di Jadwal Saya untuk cek"}
          </p>
        </div>
      </div>

      {/* External Activity Conflicts for Active Supervisor */}
      {personalExternalConflicts.length > 0 && selectedSupervisorName && (
        <div className="rounded-2xl border border-violet-300 bg-violet-50/70 p-4 dark:border-violet-900/60 dark:bg-violet-950/30">
          <h3 className="flex items-center gap-2 text-sm font-bold text-violet-900 dark:text-violet-200">
            <AlertTriangle className="h-4 w-4 text-violet-600 dark:text-violet-400" />
            Bentrok Kegiatan Eksternal ({selectedSupervisorName})
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {personalExternalConflicts.map((c) => (
              <div
                key={c.id}
                className="rounded-xl border border-violet-200 bg-white p-3 text-xs dark:border-violet-900/50 dark:bg-slate-900/80"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 dark:text-white">
                    {formatDateLongId(c.dateIso)}
                  </span>
                  <span className="rounded bg-red-100 px-1.5 py-0.5 font-mono font-bold text-red-700 dark:bg-red-900/70 dark:text-red-200">
                    Irisan {c.overlapMinutes} mnt
                  </span>
                </div>
                <p className="mt-1.5 font-semibold text-slate-800 dark:text-slate-200">
                  1. {c.eventA.title} ({c.eventA.startTime}–{c.eventA.endTime} •{" "}
                  {c.eventA.room})
                </p>
                <p className="mt-0.5 font-semibold text-slate-800 dark:text-slate-200">
                  2. {c.eventB.title} ({c.eventB.startTime}–{c.eventB.endTime} •{" "}
                  {c.eventB.room})
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama pengawas, NIM, mata kuliah, atau ruangan..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-[#10182b] dark:text-white"
          />
        </div>
        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() =>
              setExpandedIds(new Set(filtered.map((r) => r.supervisor.id)))
            }
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            Buka Semua
          </button>
          <button
            type="button"
            onClick={() => setExpandedIds(new Set())}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            Tutup Semua
          </button>
        </div>
      </div>

      {/* Conflict List */}
      {conflictReports.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50/60 px-6 py-14 text-center dark:border-emerald-900/60 dark:bg-emerald-950/25">
          <CheckCircle2 className="h-12 w-12 text-emerald-600 dark:text-emerald-400" />
          <h3 className="mt-3 text-lg font-bold text-emerald-900 dark:text-emerald-200">
            Seluruh Pengawas Bebas Bentrok!
          </h3>
          <p className="mt-1 max-w-md text-sm text-emerald-800/80 dark:text-emerald-300/80">
            Tidak ditemukan satupun jadwal mengawas yang saling bertabrakan pada
            tanggal yang sama di seluruh dataset.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#10182b]">
          Tidak ada hasil bentrok yang cocok dengan pencarian &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((report) => {
            const isExpanded = expandedIds.has(report.supervisor.id);
            return (
              <div
                key={report.supervisor.id}
                className="overflow-hidden rounded-2xl border border-red-200/90 bg-white shadow-xs dark:border-red-900/50 dark:bg-[#10182b]"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
                  <button
                    type="button"
                    onClick={() => toggleExpand(report.supervisor.id)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-700 dark:bg-red-950/80 dark:text-red-400">
                      <AlertTriangle className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="truncate font-bold text-slate-900 dark:text-white">
                          {report.supervisor.name}
                        </h4>
                        <span className="rounded-full bg-red-600 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                          {report.conflicts.length} bentrok
                        </span>
                      </div>
                      <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {report.supervisor.nim
                          ? `NIM ${report.supervisor.nim}`
                          : "Tanpa NIM"}{" "}
                        • {report.totalAssignments} total penugasan
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenSupervisorCalendar(report.supervisor.id)
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
                    >
                      <Calendar className="h-3.5 w-3.5" />
                      Lihat di Kalender
                    </button>
                    <button
                      type="button"
                      aria-label="Toggle detail bentrok"
                      onClick={() => toggleExpand(report.supervisor.id)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-red-100 bg-red-50/35 px-4 py-3.5 sm:px-5 dark:border-red-900/40 dark:bg-red-950/15">
                    <div className="space-y-2.5">
                      {report.conflicts.map((c) => (
                        <div
                          key={c.id}
                          className="rounded-xl border border-red-200/80 bg-white p-3.5 text-xs dark:border-red-900/60 dark:bg-slate-900/85"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2 dark:border-slate-800">
                            <span className="font-bold text-red-700 dark:text-red-300">
                              {formatDateLongId(c.dateIso)}
                            </span>
                            <span className="rounded bg-red-100 px-2 py-0.5 font-mono font-bold text-red-700 dark:bg-red-900/70 dark:text-red-200">
                              Irisan {formatMinutesToHHMM(c.overlapStartMinutes)}–
                              {formatMinutesToHHMM(c.overlapEndMinutes)} WIB (
                              {c.overlapMinutes} menit)
                            </span>
                          </div>
                          <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-800/50">
                              <span className="font-mono text-[10px] font-bold uppercase text-red-600 dark:text-red-400">
                                Jadwal A • {c.eventA.startTime}–{c.eventA.endTime} WIB
                              </span>
                              <p className="mt-0.5 font-bold text-slate-900 dark:text-white">
                                {c.eventA.title}
                              </p>
                              <p className="mt-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                                {c.eventA.className} • Ruang {c.eventA.room}
                              </p>
                            </div>
                            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-800/50">
                              <span className="font-mono text-[10px] font-bold uppercase text-red-600 dark:text-red-400">
                                Jadwal B • {c.eventB.startTime}–{c.eventB.endTime} WIB
                              </span>
                              <p className="mt-0.5 font-bold text-slate-900 dark:text-white">
                                {c.eventB.title}
                              </p>
                              <p className="mt-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                                {c.eventB.className} • Ruang {c.eventB.room}
                              </p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
