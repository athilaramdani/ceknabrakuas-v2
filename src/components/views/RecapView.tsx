"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpDown,
  Calendar,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Search,
} from "lucide-react";
import { formatRupiah } from "@/lib/date-utils";
import { exportRecapToCsv, exportRecapToExcel } from "@/lib/exporters";
import type { SupervisorRecap } from "@/lib/types";
import { cn } from "@/lib/utils";

type SortKey =
  | "name"
  | "nim"
  | "totalAssignments"
  | "regularCount"
  | "internationalCount"
  | "totalHonor"
  | "conflictPairsCount";

type StatusFilter = "all" | "conflict" | "safe" | "int";

interface RecapViewProps {
  recaps: SupervisorRecap[];
  onOpenSupervisorCalendar: (id: string) => void;
}

const PAGE_SIZE = 25;

export function RecapView({
  recaps,
  onOpenSupervisorCalendar,
}: RecapViewProps) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sortKey, setSortKey] = useState<SortKey>("totalAssignments");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);

  const filteredAndSorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = recaps.filter((r) => {
      if (statusFilter === "conflict" && !r.hasConflict) return false;
      if (statusFilter === "safe" && r.hasConflict) return false;
      if (statusFilter === "int" && r.internationalCount === 0) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        (r.nim && r.nim.toLowerCase().includes(q))
      );
    });

    const mult = sortDir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortKey === "name") {
        return a.name.localeCompare(b.name, "id") * mult;
      }
      if (sortKey === "nim") {
        return (a.nim || "").localeCompare(b.nim || "") * mult;
      }
      return (a[sortKey] - b[sortKey]) * mult || a.name.localeCompare(b.name, "id");
    });
  }, [recaps, query, statusFilter, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filteredAndSorted.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "name" || key === "nim" ? "asc" : "desc");
    }
    setPage(1);
  };

  const filteredTotalHonor = useMemo(
    () => filteredAndSorted.reduce((sum, r) => sum + r.totalHonor, 0),
    [filteredAndSorted]
  );

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800 dark:bg-[#10182b]">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Cari nama atau NIM pengawas..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ["all", "Semua"],
                ["conflict", "Ada Bentrok"],
                ["safe", "Aman"],
                ["int", "Ada Kelas INT"],
              ] as Array<[StatusFilter, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setStatusFilter(key);
                  setPage(1);
                }}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                  statusFilter === key
                    ? "bg-slate-900 text-white dark:bg-blue-600"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportRecapToCsv(filteredAndSorted)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => exportRecapToExcel(filteredAndSorted)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Export Excel (.xlsx)
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-600 dark:text-slate-400">
        <span>
          Menampilkan <strong className="font-mono">{filteredAndSorted.length}</strong>{" "}
          dari <strong className="font-mono">{recaps.length}</strong> pengawas
        </span>
        <span>
          Total estimasi honor baris terfilter:{" "}
          <strong className="font-mono text-emerald-700 dark:text-emerald-400">
            {formatRupiah(filteredTotalHonor)}
          </strong>
        </span>
      </div>

      {/* Data Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#10182b]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/90 text-xs font-bold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400">
                <th className="px-3 py-3 w-10">#</th>
                <th className="px-3 py-3">
                  <SortButton
                    label="NIM"
                    active={sortKey === "nim"}
                    onClick={() => toggleSort("nim")}
                  />
                </th>
                <th className="px-3 py-3">
                  <SortButton
                    label="Nama Pengawas"
                    active={sortKey === "name"}
                    onClick={() => toggleSort("name")}
                  />
                </th>
                <th className="px-3 py-3 text-right">
                  <SortButton
                    label="Penugasan"
                    active={sortKey === "totalAssignments"}
                    onClick={() => toggleSort("totalAssignments")}
                    alignRight
                  />
                </th>
                <th className="px-3 py-3 text-right">
                  <SortButton
                    label="Reguler"
                    active={sortKey === "regularCount"}
                    onClick={() => toggleSort("regularCount")}
                    alignRight
                  />
                </th>
                <th className="px-3 py-3 text-right">
                  <SortButton
                    label="INT"
                    active={sortKey === "internationalCount"}
                    onClick={() => toggleSort("internationalCount")}
                    alignRight
                  />
                </th>
                <th className="px-3 py-3 text-right">
                  <SortButton
                    label="Estimasi Honor"
                    active={sortKey === "totalHonor"}
                    onClick={() => toggleSort("totalHonor")}
                    alignRight
                  />
                </th>
                <th className="px-3 py-3 text-center">
                  <SortButton
                    label="Status"
                    active={sortKey === "conflictPairsCount"}
                    onClick={() => toggleSort("conflictPairsCount")}
                  />
                </th>
                <th className="px-3 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {pageItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-4 py-10 text-center text-sm text-slate-500"
                  >
                    Tidak ada pengawas yang cocok dengan filter saat ini.
                  </td>
                </tr>
              ) : (
                pageItems.map((r, idx) => (
                  <tr
                    key={r.id}
                    className="transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-3 font-mono text-xs text-slate-400">
                      {(safePage - 1) * PAGE_SIZE + idx + 1}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {r.nim || "-"}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                      {r.name}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-slate-900 dark:text-white">
                      {r.totalAssignments}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-600 dark:text-slate-300">
                      {r.regularCount}
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      {r.internationalCount > 0 ? (
                        <span className="rounded bg-teal-100 px-1.5 py-0.5 text-xs font-bold text-teal-800 dark:bg-teal-950/70 dark:text-teal-300">
                          {r.internationalCount}
                        </span>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      {formatRupiah(r.totalHonor)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {r.hasConflict ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-bold text-red-700 dark:bg-red-950/80 dark:text-red-300">
                          <AlertTriangle className="h-3 w-3" />
                          {r.conflictPairsCount} Bentrok
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          Aman
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenSupervisorCalendar(r.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-600 hover:text-white dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-600 dark:hover:text-white"
                      >
                        <Calendar className="h-3.5 w-3.5" />
                        Jadwal
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/70 px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-900/50">
            <span className="text-slate-600 dark:text-slate-400">
              Halaman <strong className="font-mono">{safePage}</strong> dari{" "}
              <strong className="font-mono">{totalPages}</strong>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                Sebelumnya
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function SortButton({
  label,
  active,
  onClick,
  alignRight = false,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  alignRight?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1 transition hover:text-slate-900 dark:hover:text-white",
        alignRight && "ml-auto",
        active && "text-blue-600 dark:text-blue-400"
      )}
    >
      {label}
      <ArrowUpDown className="h-3 w-3" />
    </button>
  );
}
