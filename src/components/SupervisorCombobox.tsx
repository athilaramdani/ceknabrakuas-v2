"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, ChevronDown, Search, User, X } from "lucide-react";
import type { SupervisorRecap } from "@/lib/types";
import { cn } from "@/lib/utils";

interface SupervisorComboboxProps {
  recaps: SupervisorRecap[];
  selectedId: string;
  onSelect: (id: string) => void;
  placeholder?: string;
  className?: string;
}

export function SupervisorCombobox({
  recaps,
  selectedId,
  onSelect,
  placeholder = "Cari nama atau NIM pengawas...",
  className,
}: SupervisorComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  const selected = useMemo(
    () => recaps.find((r) => r.id === selectedId) ?? null,
    [recaps, selectedId]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return recaps.slice(0, 80);
    return recaps
      .filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          (r.nim && r.nim.toLowerCase().includes(q))
      )
      .slice(0, 80);
  }, [recaps, query]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  return (
    <div ref={containerRef} className={cn("relative w-full", className)}>
      <div
        role="combobox"
        aria-controls={listboxId}
        aria-expanded={open}
        aria-haspopup="listbox"
        tabIndex={0}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setOpen((prev) => !prev);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        className={cn(
          "flex w-full items-center justify-between gap-2 rounded-xl border bg-white px-3.5 py-2.5 text-left text-sm transition cursor-pointer dark:bg-[#10182b]",
          open
            ? "border-blue-600 ring-2 ring-blue-600/15 dark:border-blue-500"
            : "border-slate-300 hover:border-slate-400 dark:border-slate-700 dark:hover:border-slate-600"
        )}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-400">
            <User className="h-4 w-4" />
          </div>
          {selected ? (
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate font-semibold text-slate-900 dark:text-white">
                  {selected.name}
                </span>
                {selected.hasConflict && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700 dark:bg-red-950/80 dark:text-red-300">
                    <AlertTriangle className="h-2.5 w-2.5" />
                    Bentrok
                  </span>
                )}
              </div>
              <p className="truncate font-mono text-xs text-slate-500 dark:text-slate-400">
                {selected.nim ? `NIM ${selected.nim}` : "Tanpa NIM"} •{" "}
                {selected.totalAssignments} penugasan
              </p>
            </div>
          ) : (
            <span className="truncate text-slate-500 dark:text-slate-400">
              {placeholder}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {selected && (
            <button
              type="button"
              aria-label="Hapus pilihan pengawas"
              onClick={(e) => {
                e.stopPropagation();
                onSelect("");
                setQuery("");
              }}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <ChevronDown
            className={cn(
              "h-4 w-4 text-slate-400 transition-transform",
              open && "rotate-180"
            )}
          />
        </div>
      </div>

      {open && (
        <div className="absolute left-0 right-0 z-50 mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-[#10182b]">
          <div className="flex items-center gap-2 border-b border-slate-200 px-3 py-2 dark:border-slate-800">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ketik nama lengkap atau NIM..."
              className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <ul
            id={listboxId}
            role="listbox"
            className="max-h-72 overflow-y-auto py-1 divide-y divide-slate-100 dark:divide-slate-800/60"
          >
            {filtered.length === 0 ? (
              <li className="px-4 py-6 text-center text-sm text-slate-500">
                Pengawas tidak ditemukan untuk &ldquo;{query}&rdquo;
              </li>
            ) : (
              filtered.map((item) => {
                const isSelected = item.id === selectedId;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        onSelect(item.id);
                        setOpen(false);
                        setQuery("");
                      }}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm transition",
                        isSelected
                          ? "bg-blue-50 text-blue-900 dark:bg-blue-950/60 dark:text-blue-100"
                          : "hover:bg-slate-50 dark:hover:bg-slate-800/60"
                      )}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-semibold text-slate-900 dark:text-slate-100">
                            {item.name}
                          </span>
                          {item.hasConflict && (
                            <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700 dark:bg-red-950/80 dark:text-red-300">
                              <AlertTriangle className="h-2.5 w-2.5" />
                              {item.conflictPairsCount}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 font-mono text-xs text-slate-500 dark:text-slate-400">
                          <span>{item.nim || "Tanpa NIM"}</span>
                          <span>•</span>
                          <span>{item.totalAssignments} jadwal</span>
                          {item.internationalCount > 0 && (
                            <span className="rounded bg-teal-100 px-1 text-[10px] font-bold text-teal-800 dark:bg-teal-950/70 dark:text-teal-300">
                              {item.internationalCount} INT
                            </span>
                          )}
                        </div>
                      </div>
                      {isSelected && (
                        <Check className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                      )}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
          {recaps.length > 80 && !query && (
            <div className="border-t border-slate-200 bg-slate-50 px-3 py-1.5 text-center text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900/70">
              Menampilkan 80 dari {recaps.length} pengawas — ketik nama/NIM untuk menyaring.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
