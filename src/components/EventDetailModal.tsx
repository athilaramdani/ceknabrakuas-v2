"use client";

import React from "react";
import {
  AlertTriangle,
  Building2,
  Calendar,
  Clock,
  FileText,
  GraduationCap,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  formatDateLongId,
  formatMinutesToHHMM,
  formatRupiah,
} from "@/lib/date-utils";
import type { CalendarEvent, ConflictPair } from "@/lib/types";
import { cn } from "@/lib/utils";

interface EventDetailModalProps {
  event: CalendarEvent | null;
  conflicts: ConflictPair[];
  onClose: () => void;
}

export function EventDetailModal({
  event,
  conflicts,
  onClose,
}: EventDetailModalProps) {
  if (!event) return null;

  const relatedConflicts = conflicts.filter(
    (c) => c.eventA.id === event.id || c.eventB.id === event.id
  );

  const isExternal = event.kind === "external";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#10182b]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Accent Banner */}
        <div
          className={cn(
            "flex items-start justify-between gap-3 border-b px-5 py-4",
            event.hasConflict
              ? "border-red-200 bg-red-50/90 dark:border-red-900/60 dark:bg-red-950/50"
              : isExternal
                ? "border-violet-200 bg-violet-50/80 dark:border-violet-900/60 dark:bg-violet-950/40"
                : event.isInternational
                  ? "border-teal-200 bg-teal-50/80 dark:border-teal-900/60 dark:bg-teal-950/40"
                  : "border-blue-200 bg-blue-50/80 dark:border-blue-900/60 dark:bg-blue-950/40"
          )}
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {event.hasConflict && (
                <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-bold text-white">
                  <AlertTriangle className="h-3 w-3" />
                  BENTROK ({relatedConflicts.length})
                </span>
              )}
              {isExternal ? (
                <span className="rounded-full bg-violet-600 px-2 py-0.5 text-[11px] font-bold text-white">
                  Eksternal • {event.category || "Umum"}
                </span>
              ) : event.isInternational ? (
                <span className="rounded-full bg-teal-600 px-2 py-0.5 text-[11px] font-bold text-white">
                  Kelas INT
                </span>
              ) : (
                <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[11px] font-bold text-white">
                  Kelas Reguler
                </span>
              )}
              {event.courseCode && (
                <span className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700 dark:bg-slate-900/70 dark:text-slate-300">
                  {event.courseCode}
                </span>
              )}
            </div>
            <h3
              id="event-modal-title"
              className="mt-2 text-lg font-bold leading-snug text-slate-900 dark:text-white"
            >
              {event.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail jadwal"
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-white/70 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="max-h-[75vh] space-y-4 overflow-y-auto px-5 py-4 text-sm">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 dark:bg-slate-900/60">
              <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Tanggal
                </p>
                <p className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                  {formatDateLongId(event.dateIso)}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 dark:bg-slate-900/60">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Waktu (WIB)
                </p>
                <p className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {event.startTime} – {event.endTime} WIB
                </p>
                <p className="text-xs text-slate-500">
                  Durasi {event.endMinutes - event.startMinutes} menit
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 dark:bg-slate-900/60">
              <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {isExternal ? "Lokasi" : "Ruangan"}
                </p>
                <p className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                  {event.room || "-"}
                </p>
              </div>
            </div>

            {!isExternal ? (
              <div className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 dark:bg-slate-900/60">
                <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Kelas & Jenis Ujian
                  </p>
                  <p className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {event.className}
                  </p>
                  {event.examType && (
                    <p className="text-xs text-slate-500">{event.examType}</p>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 dark:bg-slate-900/60">
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-violet-600 dark:text-violet-400" />
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Catatan
                  </p>
                  <p className="mt-0.5 text-slate-800 dark:text-slate-200">
                    {event.notes || "Tidak ada catatan."}
                  </p>
                </div>
              </div>
            )}
          </div>

          {!isExternal && (
            <>
              {/* Honor & Extra Metadata */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900/40">
                <div className="flex items-center gap-2.5">
                  <Wallet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <p className="text-xs text-slate-500">
                      Estimasi Honor Penugasan
                    </p>
                    <p className="font-mono text-base font-bold text-emerald-700 dark:text-emerald-400">
                      {formatRupiah(event.honorAmount)}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-3 text-xs text-slate-600 dark:text-slate-400">
                  {event.lecturerCode && (
                    <span>
                      Dosen: <strong className="font-mono text-slate-900 dark:text-slate-200">{event.lecturerCode}</strong>
                    </span>
                  )}
                  {event.coordinatorCode && (
                    <span>
                      Koord: <strong className="font-mono text-slate-900 dark:text-slate-200">{event.coordinatorCode}</strong>
                    </span>
                  )}
                  {event.roomStudentCount !== null && (
                    <span>
                      Mhs/Ruang: <strong className="font-mono text-slate-900 dark:text-slate-200">{event.roomStudentCount}</strong>
                    </span>
                  )}
                </div>
              </div>

              {/* Partners */}
              <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <Users className="h-3.5 w-3.5" />
                  Partner Pengawas ({event.partners.length})
                </div>
                {event.partners.length === 0 ? (
                  <p className="mt-1.5 text-sm text-slate-500">
                    Mengawas sendiri (tidak ada partner tercatat).
                  </p>
                ) : (
                  <ul className="mt-2 space-y-1.5">
                    {event.partners.map((p) => (
                      <li
                        key={p.id}
                        className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-sm dark:bg-slate-900/70"
                      >
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {p.name}
                        </span>
                        {p.nim && (
                          <span className="font-mono text-xs text-slate-500">
                            {p.nim}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}

          {/* Conflict Breakdown */}
          {relatedConflicts.length > 0 && (
            <div className="rounded-xl border border-red-300 bg-red-50/90 p-3.5 dark:border-red-900/70 dark:bg-red-950/40">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-red-700 dark:text-red-300">
                <AlertTriangle className="h-4 w-4" />
                Detail Jadwal Bentrok
              </div>
              <ul className="mt-2 space-y-2">
                {relatedConflicts.map((c) => {
                  const other = c.eventA.id === event.id ? c.eventB : c.eventA;
                  return (
                    <li
                      key={c.id}
                      className="rounded-lg border border-red-200 bg-white/90 p-2.5 text-xs dark:border-red-900/60 dark:bg-slate-900/80"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-red-800 dark:text-red-200">
                          {other.title}
                        </span>
                        <span className="shrink-0 rounded bg-red-100 px-1.5 py-0.5 font-mono font-bold text-red-700 dark:bg-red-900/70 dark:text-red-200">
                          Irisan {c.overlapMinutes} mnt
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-slate-600 dark:text-slate-300">
                        {other.startTime} – {other.endTime} WIB • {other.room}
                        {other.className !== "-" ? ` • ${other.className}` : ""}
                      </p>
                      <p className="mt-0.5 text-[11px] text-red-600 dark:text-red-400">
                        Tumpang tindih pada{" "}
                        {formatMinutesToHHMM(c.overlapStartMinutes)} –{" "}
                        {formatMinutesToHHMM(c.overlapEndMinutes)} WIB
                      </p>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/50">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
