"use client";

import React, { useCallback, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  ShieldCheck,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface UploadZoneProps {
  onFileSelected: (file: File) => Promise<void>;
  onLoadDemo: () => void;
  isLoading: boolean;
  error: string | null;
  compact?: boolean;
}

export function UploadZone({
  onFileSelected,
  onLoadDemo,
  isLoading,
  error,
  compact = false,
}: UploadZoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFiles = useCallback(
    async (files: FileList | null) => {
      if (!files || files.length === 0) return;
      await onFileSelected(files[0]);
    },
    [onFileSelected]
  );

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const onDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    await handleFiles(e.dataTransfer.files);
  };

  return (
    <div className={cn("w-full", compact ? "" : "max-w-3xl mx-auto")}>
      <div
        role="button"
        tabIndex={0}
        aria-label="Unggah file jadwal CSV atau Excel"
        onClick={() => !isLoading && inputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !isLoading) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        className={cn(
          "group relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed transition-all duration-200 cursor-pointer",
          compact ? "p-6" : "px-6 py-12 sm:px-10 sm:py-14",
          isDragging
            ? "border-blue-600 bg-blue-50/80 dark:border-blue-400 dark:bg-blue-950/30 scale-[1.01]"
            : "border-slate-300 bg-white hover:border-blue-500 hover:bg-slate-50/70 dark:border-slate-700 dark:bg-[#10182b] dark:hover:border-blue-500/80 dark:hover:bg-[#141f38]",
          isLoading && "pointer-events-none opacity-80"
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".csv,.xlsx,.xls"
          className="hidden"
          onChange={(e) => {
            void handleFiles(e.target.files);
            e.target.value = "";
          }}
        />

        <div
          className={cn(
            "mb-4 flex h-14 w-14 items-center justify-center rounded-xl border transition-colors",
            isDragging
              ? "border-blue-500 bg-blue-600 text-white"
              : "border-blue-100 bg-blue-50 text-blue-700 group-hover:bg-blue-600 group-hover:text-white dark:border-blue-900/60 dark:bg-blue-950/60 dark:text-blue-400"
          )}
        >
          {isLoading ? (
            <Loader2 className="h-7 w-7 animate-spin" />
          ) : (
            <UploadCloud className="h-7 w-7" />
          )}
        </div>

        <h3 className="text-center text-lg font-bold tracking-tight text-slate-900 dark:text-white">
          {isLoading
            ? "Memproses jadwal di browser..."
            : "Tarik & lepas file jadwal UAS di sini"}
        </h3>
        <p className="mt-1.5 max-w-md text-center text-sm text-slate-600 dark:text-slate-400">
          Atau klik untuk memilih file dari perangkat Anda. Mendukung format{" "}
          <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
            .xlsx
          </span>
          ,{" "}
          <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
            .xls
          </span>
          , dan{" "}
          <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
            .csv
          </span>{" "}
          (delimiter titik koma maupun koma).
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700">
            <FileSpreadsheet className="h-4 w-4" />
            Pilih File Jadwal
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onLoadDemo();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-blue-400 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500 dark:hover:text-blue-300"
          >
            <Sparkles className="h-4 w-4" />
            Coba Data Demo Sintetis
          </button>
        </div>

        {!compact && (
          <div className="mt-7 grid w-full max-w-2xl grid-cols-1 gap-3 border-t border-slate-200 pt-5 text-left sm:grid-cols-3 dark:border-slate-800">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
              <div className="text-xs text-slate-600 dark:text-slate-400">
                <p className="font-semibold text-slate-800 dark:text-slate-200">
                  Deteksi Header Otomatis
                </p>
                <p>Lewati baris peraturan & kenali sheet Jadwal otomatis.</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
              <div className="text-xs text-slate-600 dark:text-slate-400">
                <p className="font-semibold text-slate-800 dark:text-slate-200">
                  Kalender Tanggal Aktual
                </p>
                <p>Multi-minggu akurat, jam otomatis hingga 22:00+ WIB.</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div className="text-xs text-slate-600 dark:text-slate-400">
                <p className="font-semibold text-slate-800 dark:text-slate-200">
                  100% Client-Side & Privat
                </p>
                <p>No. HP & rekening otomatis dibuang, tanpa upload server.</p>
              </div>
            </div>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-200"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
          <div>
            <p className="font-semibold">Gagal memproses file</p>
            <p className="mt-0.5 text-xs leading-relaxed opacity-90">{error}</p>
          </div>
        </div>
      )}
    </div>
  );
}
