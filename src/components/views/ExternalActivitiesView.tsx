"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  Clock,
  Edit3,
  Info,
  MapPin,
  Plus,
  Trash2,
} from "lucide-react";
import { formatDateLongId, parseTimeToMinutes } from "@/lib/date-utils";
import type {
  ConflictPair,
  ExternalActivity,
  ExternalCategory,
} from "@/lib/types";
import { cn } from "@/lib/utils";

const CATEGORIES: ExternalCategory[] = [
  "Rapat",
  "Praktikum",
  "Kuliah",
  "Asistensi",
  "Organisasi",
  "Pribadi",
];

interface ExternalActivitiesViewProps {
  activities: ExternalActivity[];
  datasetDates: string[];
  personalConflicts: ConflictPair[];
  selectedSupervisorName: string | null;
  onAdd: (activity: Omit<ExternalActivity, "id">) => void;
  onUpdate: (activity: ExternalActivity) => void;
  onDelete: (id: string) => void;
  onResetAll: () => void;
}

export function ExternalActivitiesView({
  activities,
  datasetDates,
  personalConflicts,
  selectedSupervisorName,
  onAdd,
  onUpdate,
  onDelete,
  onResetAll,
}: ExternalActivitiesViewProps) {
  const defaultDate = datasetDates[0] || "2027-01-04";

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ExternalCategory>("Rapat");
  const [dateIso, setDateIso] = useState(defaultDate);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("11:00");
  const [location, setLocation] = useState("");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const datasetDateSet = useMemo(() => new Set(datasetDates), [datasetDates]);

  const conflictingExtIds = useMemo(() => {
    const map = new Map<string, ConflictPair[]>();
    for (const c of personalConflicts) {
      for (const ev of [c.eventA, c.eventB]) {
        if (ev.kind === "external") {
          const extId = ev.id.replace(/^ext-/, "");
          map.set(extId, [...(map.get(extId) || []), c]);
        }
      }
    }
    return map;
  }, [personalConflicts]);

  const sortedActivities = useMemo(
    () =>
      [...activities].sort(
        (a, b) =>
          a.dateIso.localeCompare(b.dateIso) || a.startMinutes - b.startMinutes
      ),
    [activities]
  );

  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setCategory("Rapat");
    setDateIso(defaultDate);
    setStartTime("09:00");
    setEndTime("11:00");
    setLocation("");
    setNotes("");
    setFormError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setFormError("Nama kegiatan wajib diisi.");
      return;
    }
    if (!dateIso) {
      setFormError("Tanggal kegiatan wajib dipilih.");
      return;
    }
    const startMin = parseTimeToMinutes(startTime);
    const endMin = parseTimeToMinutes(endTime);
    if (startMin === null || endMin === null) {
      setFormError("Format jam mulai atau jam selesai tidak valid.");
      return;
    }
    if (endMin <= startMin) {
      setFormError("Jam selesai harus lebih akhir daripada jam mulai.");
      return;
    }

    const payload = {
      title: trimmedTitle,
      category,
      dateIso,
      startTime,
      endTime,
      startMinutes: startMin,
      endMinutes: endMin,
      location: location.trim(),
      notes: notes.trim(),
    };

    if (editingId) {
      onUpdate({ id: editingId, ...payload });
    } else {
      onAdd(payload);
    }
    resetForm();
  };

  const startEdit = (act: ExternalActivity) => {
    setEditingId(act.id);
    setTitle(act.title);
    setCategory(act.category);
    setDateIso(act.dateIso);
    setStartTime(act.startTime);
    setEndTime(act.endTime);
    setLocation(act.location);
    setNotes(act.notes);
    setFormError(null);
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Add / Edit Form */}
      <div className="lg:col-span-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#10182b]">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingId
                  ? "Edit Kegiatan Eksternal"
                  : "Tambah Kegiatan Eksternal"}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Kegiatan eksternal tampil di kalender &amp; ikut dicek bentrok,
                tanpa masuk perhitungan honor mengawas.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5 text-sm">
            <div>
              <label
                htmlFor="ext-title"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Nama Kegiatan *
              </label>
              <input
                id="ext-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Rapat Asprak, Praktikum PBO, Kuliah..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="ext-category"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Kategori
                </label>
                <select
                  id="ext-category"
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as ExternalCategory)
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="ext-date"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Tanggal *
                </label>
                <input
                  id="ext-date"
                  type="date"
                  value={dateIso}
                  onChange={(e) => setDateIso(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="ext-start"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Jam Mulai *
                </label>
                <input
                  id="ext-start"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="ext-end"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Jam Selesai *
                </label>
                <input
                  id="ext-end"
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="ext-location"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Lokasi (Opsional)
              </label>
              <input
                id="ext-location"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Contoh: Lab Dasar IF, Gedung TULT, Online..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="ext-notes"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Catatan (Opsional)
              </label>
              <textarea
                id="ext-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Catatan singkat kegiatan..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            {formError && (
              <div className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                {formError}
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-violet-700"
              >
                <Plus className="h-4 w-4" />
                {editingId ? "Simpan Perubahan" : "Tambah Kegiatan"}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Batal
                </button>
              )}
            </div>
          </form>
        </div>
      </div>

      {/* Right: Activity List */}
      <div className="lg:col-span-7">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#10182b]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5 dark:border-slate-800">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Daftar Kegiatan Eksternal ({sortedActivities.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {selectedSupervisorName
                  ? `Pengecekan bentrok aktif terhadap jadwal ${selectedSupervisorName}.`
                  : "Pilih pengawas di menu Jadwal Saya untuk melihat status bentrok otomatis."}
              </p>
            </div>
            {sortedActivities.length > 0 && (
              <button
                type="button"
                onClick={onResetAll}
                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus Semua
              </button>
            )}
          </div>

          {sortedActivities.length === 0 ? (
            <div className="py-12 text-center">
              <Calendar className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
              <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-300">
                Belum ada kegiatan eksternal
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Tambahkan jadwal rapat, kuliah, praktikum, asistensi, atau urusan
                pribadi untuk memastikan tidak bertabrakan dengan jadwal mengawas.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {sortedActivities.map((act) => {
                const conflicts = conflictingExtIds.get(act.id) || [];
                const isOutsideUas =
                  datasetDateSet.size > 0 && !datasetDateSet.has(act.dateIso);

                return (
                  <div
                    key={act.id}
                    className={cn(
                      "rounded-xl border p-4 transition",
                      conflicts.length > 0
                        ? "border-red-300 bg-red-50/50 dark:border-red-900/60 dark:bg-red-950/25"
                        : "border-slate-200 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-900/50"
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-800 dark:bg-violet-950/80 dark:text-violet-300">
                            {act.category}
                          </span>
                          {conflicts.length > 0 && (
                            <span className="inline-flex items-center gap-1 rounded bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white">
                              <AlertTriangle className="h-3 w-3" />
                              BENTROK ({conflicts.length})
                            </span>
                          )}
                          {isOutsideUas && (
                            <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">
                              <Info className="h-3 w-3" />
                              Di luar periode UAS
                            </span>
                          )}
                        </div>
                        <h4 className="mt-1.5 font-bold text-slate-900 dark:text-white">
                          {act.title}
                        </h4>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" />
                            {formatDateLongId(act.dateIso)}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono font-semibold">
                            <Clock className="h-3.5 w-3.5" />
                            {act.startTime}–{act.endTime} WIB
                          </span>
                          {act.location && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5" />
                              {act.location}
                            </span>
                          )}
                        </div>
                        {act.notes && (
                          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                            {act.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Edit ${act.title}`}
                          onClick={() => startEdit(act)}
                          className="rounded-lg p-2 text-slate-500 transition hover:bg-white hover:text-blue-600 dark:hover:bg-slate-800 dark:hover:text-blue-400"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Hapus ${act.title}`}
                          onClick={() => onDelete(act.id)}
                          className="rounded-lg p-2 text-slate-500 transition hover:bg-white hover:text-red-600 dark:hover:bg-slate-800 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
