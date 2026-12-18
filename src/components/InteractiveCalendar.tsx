"use client";

import React, { useMemo } from "react";
import {
  AlertTriangle,
  Building2,
  CalendarOff,
  Clock,
  Users,
} from "lucide-react";
import {
  formatDateHeaderId,
  formatDateLongId,
  formatMinutesToHHMM,
  formatRupiah,
} from "@/lib/date-utils";
import {
  assignOverlapLanes,
  computeDynamicHourBounds,
} from "@/lib/schedule-engine";
import type { CalendarEvent } from "@/lib/types";
import { cn } from "@/lib/utils";

interface InteractiveCalendarProps {
  visibleDates: string[];
  events: CalendarEvent[];
  showPartners: boolean;
  showHonor: boolean;
  viewMode: "grid" | "agenda";
  onEventClick: (event: CalendarEvent) => void;
}

const HOUR_HEIGHT_PX = 78;

export function InteractiveCalendar({
  visibleDates,
  events,
  showPartners,
  showHonor,
  viewMode,
  onEventClick,
}: InteractiveCalendarProps) {
  const visibleDateSet = useMemo(() => new Set(visibleDates), [visibleDates]);

  const visibleEvents = useMemo(
    () => events.filter((ev) => visibleDateSet.has(ev.dateIso)),
    [events, visibleDateSet]
  );

  // Dynamic hour range from ALL visible events (never hardcoded to 21:00!)
  const { startHour, endHour } = useMemo(
    () => computeDynamicHourBounds(visibleEvents),
    [visibleEvents]
  );

  const hours = useMemo(() => {
    const arr: number[] = [];
    for (let h = startHour; h <= endHour; h++) {
      arr.push(h);
    }
    return arr;
  }, [startHour, endHour]);

  const laidOutByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const d of visibleDates) {
      map.set(d, []);
    }
    for (const ev of visibleEvents) {
      const list = map.get(ev.dateIso);
      if (list) list.push(ev);
    }
    for (const [d, list] of map.entries()) {
      map.set(d, assignOverlapLanes(list));
    }
    return map;
  }, [visibleDates, visibleEvents]);

  if (visibleDates.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-[#10182b]">
        <CalendarOff className="h-10 w-10 text-slate-400" />
        <h4 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
          Tidak ada tanggal untuk ditampilkan
        </h4>
        <p className="mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
          Filter aktif menyaring seluruh hari pada rentang ini. Matikan filter
          &ldquo;Hanya hari dengan jadwal mengawas&rdquo; atau pilih rentang tanggal lain.
        </p>
      </div>
    );
  }

  if (viewMode === "agenda") {
    return (
      <div className="space-y-3" data-testid="calendar-agenda-view">
        {visibleDates.map((dateIso) => {
          const dayEvents = (laidOutByDate.get(dateIso) || []).sort(
            (a, b) => a.startMinutes - b.startMinutes
          );
          const hasDayConflict = dayEvents.some((e) => e.hasConflict);
          return (
            <div
              key={dateIso}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#10182b]"
            >
              <div
                className={cn(
                  "flex items-center justify-between border-b px-4 py-2.5",
                  hasDayConflict
                    ? "border-red-200 bg-red-50/70 dark:border-red-900/50 dark:bg-red-950/30"
                    : "border-slate-100 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-900/60"
                )}
              >
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    {formatDateLongId(dateIso)}
                  </span>
                  {hasDayConflict && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white">
                      <AlertTriangle className="h-3 w-3" />
                      Bentrok
                    </span>
                  )}
                </div>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                  {dayEvents.length} jadwal
                </span>
              </div>

              {dayEvents.length === 0 ? (
                <div className="px-4 py-3 text-xs italic text-slate-400 dark:text-slate-500">
                  Tidak ada jadwal pada tanggal ini.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {dayEvents.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => onEventClick(ev)}
                      className={cn(
                        "flex w-full flex-col gap-1.5 px-4 py-3 text-left transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between dark:hover:bg-slate-800/40",
                        ev.hasConflict &&
                          "bg-red-50/40 hover:bg-red-50/80 dark:bg-red-950/20"
                      )}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-xs font-bold",
                              ev.hasConflict
                                ? "bg-red-100 text-red-800 dark:bg-red-900/70 dark:text-red-200"
                                : ev.kind === "external"
                                  ? "bg-violet-100 text-violet-800 dark:bg-violet-900/60 dark:text-violet-200"
                                  : ev.isInternational
                                    ? "bg-teal-100 text-teal-800 dark:bg-teal-900/60 dark:text-teal-200"
                                    : "bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-200"
                            )}
                          >
                            <Clock className="h-3 w-3" />
                            {ev.startTime} – {ev.endTime}
                          </span>
                          {ev.isInternational && (
                            <span className="rounded bg-teal-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              INT
                            </span>
                          )}
                          {ev.kind === "external" && (
                            <span className="rounded bg-violet-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              {ev.category || "Eksternal"}
                            </span>
                          )}
                          {ev.hasConflict && (
                            <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              BENTROK
                            </span>
                          )}
                        </div>
                        <p className="font-bold text-slate-900 dark:text-white">
                          {ev.title}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                          <span className="font-mono font-medium">
                            {ev.className}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Building2 className="h-3.5 w-3.5" />
                            {ev.room}
                          </span>
                          {showPartners && ev.partners.length > 0 && (
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-3.5 w-3.5" />
                              {ev.partners.map((p) => p.name).join(", ")}
                            </span>
                          )}
                        </div>
                      </div>
                      {showHonor && ev.kind === "exam" && (
                        <div className="shrink-0 font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400">
                          {formatRupiah(ev.honorAmount)}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  const totalHeightPx = (endHour - startHour) * HOUR_HEIGHT_PX;
  const colMinWidthPx = visibleDates.length <= 5 ? 190 : 172;

  return (
    <div
      data-testid="calendar-grid-view"
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-[#10182b]"
    >
      {/* Legend & Scroll Hint Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/90 px-4 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900/70">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
            <span className="h-2.5 w-2.5 rounded-xs bg-blue-600" />
            Reguler
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
            <span className="h-2.5 w-2.5 rounded-xs bg-teal-600" />
            Internasional (INT)
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
            <span className="h-2.5 w-2.5 rounded-xs bg-violet-600" />
            Kegiatan Eksternal
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-red-700 dark:text-red-400">
            <span className="h-2.5 w-2.5 rounded-xs bg-red-600" />
            Bentrok
          </span>
        </div>
        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
          {visibleDates.length} hari • {formatMinutesToHHMM(startHour * 60)}–
          {formatMinutesToHHMM(endHour * 60)} WIB • Klik kartu untuk detail
        </span>
      </div>

      {/* Scrollable Multi-Week Calendar Viewport */}
      <div className="calendar-scroll relative max-h-[760px] overflow-auto">
        <div
          className="relative"
          style={{
            minWidth: `${68 + visibleDates.length * colMinWidthPx}px`,
          }}
        >
          {/* Sticky Date Headers */}
          <div className="sticky top-0 z-30 flex border-b border-slate-200 bg-slate-50/95 backdrop-blur-xs dark:border-slate-800 dark:bg-[#0e1629]/95">
            {/* Corner Time Axis Header */}
            <div className="sticky left-0 z-40 flex w-[68px] shrink-0 items-center justify-center border-r border-slate-200 bg-slate-100/95 px-2 py-3 font-mono text-[11px] font-bold tracking-wider text-slate-500 dark:border-slate-800 dark:bg-[#0c1324] dark:text-slate-400">
              WIB
            </div>

            <div
              className="grid flex-1"
              style={{
                gridTemplateColumns: `repeat(${visibleDates.length}, minmax(${colMinWidthPx}px, 1fr))`,
              }}
            >
              {visibleDates.map((dateIso) => {
                const hdr = formatDateHeaderId(dateIso);
                const dayEvents = laidOutByDate.get(dateIso) || [];
                const hasConflict = dayEvents.some((e) => e.hasConflict);
                const isEmptyDay = dayEvents.length === 0;

                return (
                  <div
                    key={dateIso}
                    data-date-col={dateIso}
                    className={cn(
                      "border-r border-slate-200 px-3 py-2.5 last:border-r-0 dark:border-slate-800",
                      hasConflict && "bg-red-50/70 dark:bg-red-950/30",
                      isEmptyDay && "opacity-70"
                    )}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-900 dark:text-white">
                        {hdr.dayName}
                      </span>
                      {hasConflict ? (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-red-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                          <AlertTriangle className="h-2.5 w-2.5" />
                          {dayEvents.length}
                        </span>
                      ) : dayEvents.length > 0 ? (
                        <span className="rounded-full bg-blue-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                          {dayEvents.length}
                        </span>
                      ) : (
                        <span className="font-mono text-[10px] text-slate-400">
                          Kosong
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 font-mono text-xs font-semibold text-slate-600 dark:text-slate-400">
                      {hdr.dayNum} {hdr.monthShort} {hdr.year}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Calendar Body */}
          <div className="relative flex" style={{ height: `${totalHeightPx}px` }}>
            {/* Sticky Time Axis */}
            <div className="sticky left-0 z-20 w-[68px] shrink-0 border-r border-slate-200 bg-white/95 dark:border-slate-800 dark:bg-[#10182b]/95">
              {hours.slice(0, -1).map((hour, idx) => (
                <div
                  key={hour}
                  className="relative border-b border-slate-100 dark:border-slate-800/70"
                  style={{ height: `${HOUR_HEIGHT_PX}px` }}
                >
                  <span
                    className={cn(
                      "absolute right-2.5 font-mono text-[11px] font-medium text-slate-500 tabular-nums dark:text-slate-400",
                      idx === 0 ? "top-1" : "-top-2"
                    )}
                  >
                    {formatMinutesToHHMM(hour * 60)}
                  </span>
                </div>
              ))}
            </div>

            {/* Day Columns Grid */}
            <div
              className="relative grid flex-1"
              style={{
                gridTemplateColumns: `repeat(${visibleDates.length}, minmax(${colMinWidthPx}px, 1fr))`,
              }}
            >
              {visibleDates.map((dateIso) => {
                const dayEvents = laidOutByDate.get(dateIso) || [];
                const isEmptyDay = dayEvents.length === 0;

                return (
                  <div
                    key={dateIso}
                    className={cn(
                      "relative border-r border-slate-200 last:border-r-0 dark:border-slate-800",
                      isEmptyDay && "bg-slate-50/45 dark:bg-slate-900/20"
                    )}
                  >
                    {/* Horizontal Hour & Half-Hour Gridlines */}
                    {hours.slice(0, -1).map((hour) => (
                      <div
                        key={hour}
                        className="relative border-b border-slate-100 dark:border-slate-800/70"
                        style={{ height: `${HOUR_HEIGHT_PX}px` }}
                      >
                        <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-slate-100/90 dark:border-slate-800/40" />
                      </div>
                    ))}

                    {/* Positioned Event Cards */}
                    {dayEvents.map((ev) => {
                      const topPx =
                        ((ev.startMinutes - startHour * 60) / 60) *
                        HOUR_HEIGHT_PX;
                      const rawHeightPx =
                        ((ev.endMinutes - ev.startMinutes) / 60) *
                        HOUR_HEIGHT_PX;
                      const heightPx = Math.max(46, rawHeightPx - 4);
                      const widthPct = 100 / ev.laneCount;
                      const leftPct = ev.laneIndex * widthPct;
                      const compactCard = heightPx < 96 || ev.laneCount >= 2;

                      const cardTone = ev.hasConflict
                        ? "border-red-600 bg-red-50/95 text-red-950 ring-1 ring-red-500/30 hover:bg-red-100/90 dark:border-red-500 dark:bg-red-950/85 dark:text-red-50"
                        : ev.kind === "external"
                          ? "border-violet-600 bg-violet-50/95 text-violet-950 hover:bg-violet-100/90 dark:border-violet-400 dark:bg-violet-950/75 dark:text-violet-50"
                          : ev.isInternational
                            ? "border-teal-600 bg-teal-50/95 text-teal-950 hover:bg-teal-100/90 dark:border-teal-400 dark:bg-teal-950/75 dark:text-teal-50"
                            : "border-blue-600 bg-blue-50/95 text-slate-950 hover:bg-blue-100/85 dark:border-blue-400 dark:bg-blue-950/75 dark:text-blue-50";

                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => onEventClick(ev)}
                          title={`${ev.title} (${ev.startTime}–${ev.endTime} WIB) • ${ev.room}`}
                          style={{
                            top: `${topPx + 2}px`,
                            height: `${heightPx}px`,
                            left: `calc(${leftPct}% + 3px)`,
                            width: `calc(${widthPct}% - 6px)`,
                          }}
                          className={cn(
                            "group absolute z-10 flex flex-col overflow-hidden rounded-lg border border-l-4 px-2 py-1.5 text-left shadow-xs transition-all duration-150 hover:z-20 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-blue-500",
                            cardTone
                          )}
                        >
                          {/* Row 1: Time + Critical Badges */}
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate font-mono text-[10px] font-bold tracking-tight opacity-85 tabular-nums">
                              {ev.startTime}–{ev.endTime}
                            </span>
                            <div className="flex shrink-0 items-center gap-0.5">
                              {ev.isInternational && (
                                <span className="rounded bg-teal-600 px-1 py-0.2 text-[9px] font-extrabold text-white">
                                  INT
                                </span>
                              )}
                              {ev.kind === "external" && (
                                <span className="rounded bg-violet-600 px-1 py-0.2 text-[9px] font-extrabold text-white">
                                  EXT
                                </span>
                              )}
                              {ev.hasConflict && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-red-600 px-1 py-0.2 text-[9px] font-extrabold text-white">
                                  <AlertTriangle className="h-2.5 w-2.5" />
                                  {!compactCard && "BENTROK"}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Row 2: Title */}
                          <p
                            className={cn(
                              "mt-0.5 font-bold leading-tight",
                              compactCard
                                ? "line-clamp-1 text-[11px]"
                                : "line-clamp-2 text-xs"
                            )}
                          >
                            {ev.title}
                          </p>

                          {/* Row 3: Class & Room */}
                          <p className="mt-0.5 truncate font-mono text-[10px] opacity-80">
                            {ev.className !== "-" ? `${ev.className} • ` : ""}
                            {ev.room}
                          </p>

                          {/* Row 4: Partners (when enabled & space permits) */}
                          {showPartners &&
                            ev.partners.length > 0 &&
                            heightPx >= 108 && (
                              <p className="mt-0.5 truncate text-[10px] opacity-75">
                                Partner: {ev.partners.map((p) => p.name).join(", ")}
                              </p>
                            )}

                          {/* Row 5: Honor (when enabled & exam) */}
                          {showHonor &&
                            ev.kind === "exam" &&
                            heightPx >= 86 && (
                              <div className="mt-auto pt-1">
                                <span className="inline-block rounded bg-white/75 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-800 dark:bg-slate-950/60 dark:text-emerald-300">
                                  {formatRupiah(ev.honorAmount)}
                                </span>
                              </div>
                            )}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
