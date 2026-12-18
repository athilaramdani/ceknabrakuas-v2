"use client";

import React from "react";
import {
  Database,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Wallet,
} from "lucide-react";
import { formatRupiah } from "@/lib/date-utils";
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type ParsedDataset,
} from "@/lib/types";
import { cn } from "@/lib/utils";

interface SettingsViewProps {
  settings: AppSettings;
  onSettingsChange: (next: AppSettings) => void;
  theme: "light" | "dark";
  onThemeChange: (next: "light" | "dark") => void;
  dataset: ParsedDataset | null;
  onOpenUploadModal: () => void;
  onLoadDemo: () => void;
  onClearDataset: () => void;
}

export function SettingsView({
  settings,
  onSettingsChange,
  theme,
  onThemeChange,
  dataset,
  onOpenUploadModal,
  onLoadDemo,
  onClearDataset,
}: SettingsViewProps) {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Honor Configuration */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-[#10182b]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-emerald-50 p-2 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Tarif Estimasi Honor Pengawas
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ubah nominal apabila ketentuan honor berbeda pada semester
                berikutnya. Perhitungan diperbarui langsung tanpa parsing ulang.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              onSettingsChange({
                ...settings,
                regularHonor: DEFAULT_SETTINGS.regularHonor,
                internationalHonor: DEFAULT_SETTINGS.internationalHonor,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Default
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="setting-reg-honor"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Honor Kelas Reguler (Rp / penugasan)
            </label>
            <input
              id="setting-reg-honor"
              type="number"
              min={0}
              step={1000}
              value={settings.regularHonor}
              onChange={(e) =>
                onSettingsChange({
                  ...settings,
                  regularHonor: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm font-semibold text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Default: {formatRupiah(DEFAULT_SETTINGS.regularHonor)}
            </p>
          </div>

          <div>
            <label
              htmlFor="setting-int-honor"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Honor Kelas Internasional / INT (Rp / penugasan)
            </label>
            <input
              id="setting-int-honor"
              type="number"
              min={0}
              step={1000}
              value={settings.internationalHonor}
              onChange={(e) =>
                onSettingsChange({
                  ...settings,
                  internationalHonor: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm font-semibold text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Default: {formatRupiah(DEFAULT_SETTINGS.internationalHonor)} —
              dikenali otomatis bila kolom Kelas mengandung &ldquo;INT&rdquo;.
            </p>
          </div>
        </div>
      </section>

      {/* Data Cleaning Policies */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-[#10182b]">
        <div className="flex items-center gap-2.5">
          <div className="rounded-xl bg-blue-50 p-2 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400">
            <Database className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Kebijakan Baris Tersembunyi &amp; Duplikasi Data
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ujian paralel pada ruangan berbeda tidak pernah dihapus otomatis.
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-slate-200 p-4 hover:bg-slate-50/70 dark:border-slate-800 dark:hover:bg-slate-900/50">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Abaikan baris tersembunyi (hidden rows) pada Excel
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Mencegah baris yang sengaja disembunyikan admin pada sheet Jadwal
                menyebabkan double counting.{" "}
                {dataset && (
                  <strong className="font-mono text-slate-700 dark:text-slate-200">
                    (Terdeteksi {dataset.diagnostics.hiddenRowsCount} baris
                    tersembunyi di file aktif)
                  </strong>
                )}
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.excludeHiddenRows}
              onChange={(e) =>
                onSettingsChange({
                  ...settings,
                  excludeHiddenRows: e.target.checked,
                })
              }
              className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
          </label>

          <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-slate-200 p-4 hover:bg-slate-50/70 dark:border-slate-800 dark:hover:bg-slate-900/50">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Hapus duplikat identik otomatis
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Hanya menghapus baris yang 100% identik (tanggal, jam, ruangan,
                mata kuliah, kelas, dan pengawas sama persis). Ujian paralel lintas
                ruangan tetap dipertahankan.{" "}
                {dataset && (
                  <strong className="font-mono text-slate-700 dark:text-slate-200">
                    (Terdeteksi {dataset.diagnostics.exactDuplicateRowsCount}{" "}
                    duplikat identik)
                  </strong>
                )}
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.deduplicateExactRows}
              onChange={(e) =>
                onSettingsChange({
                  ...settings,
                  deduplicateExactRows: e.target.checked,
                })
              }
              className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
          </label>
        </div>
      </section>

      {/* Theme & Dataset Management */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#10182b]">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Tampilan Antarmuka
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Pilih tema terang atau gelap sesuai kenyamanan Anda.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onThemeChange("light")}
              className={cn(
                "flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition",
                theme === "light"
                  ? "border-blue-600 bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200"
                  : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              )}
            >
              <Sun className="h-4 w-4" />
              Light Mode
            </button>
            <button
              type="button"
              onClick={() => onThemeChange("dark")}
              className={cn(
                "flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition",
                theme === "dark"
                  ? "border-blue-500 bg-blue-950/70 text-blue-200"
                  : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              )}
            >
              <Moon className="h-4 w-4" />
              Dark Mode
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#10182b]">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Sumber Data Sesi Ini
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {dataset
              ? `Aktif: ${dataset.fileName}`
              : "Belum ada file jadwal yang dimuat."}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onOpenUploadModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Upload className="h-3.5 w-3.5" />
              Ganti File
            </button>
            <button
              type="button"
              onClick={onLoadDemo}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Muat Demo
            </button>
            {dataset && (
              <button
                type="button"
                onClick={onClearDataset}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Bersihkan
              </button>
            )}
          </div>
        </section>
      </div>

      {/* Privacy & Security Statement */}
      <section className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 dark:border-emerald-900/60 dark:bg-emerald-950/25">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <div className="text-xs leading-relaxed text-emerald-950 dark:text-emerald-100">
            <h4 className="text-sm font-bold">
              Jaminan Keamanan &amp; Privasi Data (100% Client-Side)
            </h4>
            <p className="mt-1 opacity-90">
              Seluruh file CSV maupun Excel yang Anda unggah diproses sepenuhnya di
              memori browser perangkat Anda. Tidak ada data jadwal, NIM, maupun
              identitas pengawas yang dikirim ke server Vercel atau pihak ketiga.
              Kolom sensitif seperti <strong>Nomor HP</strong> dan{" "}
              <strong>Nomor Rekening / Bank</strong> otomatis dibuang saat parsing
              dan tidak pernah ditampilkan, disimpan, maupun diekspor.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
