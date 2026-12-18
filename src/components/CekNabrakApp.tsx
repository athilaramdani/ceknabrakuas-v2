"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  CalendarPlus,
  FileSpreadsheet,
  LayoutDashboard,
  Menu,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  Table2,
  Upload,
  X,
} from "lucide-react";
import { createDemoDataset } from "@/lib/demo-data";
import { parseScheduleFile } from "@/lib/parser";
import {
  buildPersonalSchedule,
  computeAllSupervisorsAnalytics,
  getActiveSessions,
  getDatasetDatePeriod,
} from "@/lib/schedule-engine";
import {
  DEFAULT_CALENDAR_FILTER,
  DEFAULT_SETTINGS,
  type AppSettings,
  type CalendarFilterState,
  type ExternalActivity,
  type ParsedDataset,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { UploadZone } from "@/components/UploadZone";
import { ConflictsView } from "@/components/views/ConflictsView";
import { ExternalActivitiesView } from "@/components/views/ExternalActivitiesView";
import { MyScheduleView } from "@/components/views/MyScheduleView";
import { OverviewView } from "@/components/views/OverviewView";
import { RecapView } from "@/components/views/RecapView";
import { SettingsView } from "@/components/views/SettingsView";

type NavTab =
  | "overview"
  | "schedule"
  | "conflicts"
  | "external"
  | "recap"
  | "settings";

const STORAGE_SETTINGS_KEY = "ceknabrakuas_v2_settings";
const STORAGE_EXTERNAL_KEY = "ceknabrakuas_v2_external";
const STORAGE_THEME_KEY = "ceknabrakuas_v2_theme";

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: "overview",
    label: "Ringkasan",
    description: "Statistik global & distribusi jadwal",
    icon: LayoutDashboard,
  },
  {
    id: "schedule",
    label: "Jadwal Saya",
    description: "Kalender dinamis & honor personal",
    icon: CalendarDays,
  },
  {
    id: "conflicts",
    label: "Deteksi Bentrok",
    description: "Pengecekan bentrok seluruh pengawas",
    icon: AlertTriangle,
  },
  {
    id: "external",
    label: "Kegiatan Eksternal",
    description: "Kelola agenda di luar mengawas",
    icon: CalendarPlus,
  },
  {
    id: "recap",
    label: "Rekap Pengawas",
    description: "Tabel lengkap, filter & export",
    icon: Table2,
  },
  {
    id: "settings",
    label: "Pengaturan",
    description: "Honor, kebijakan data & tema",
    icon: Settings,
  },
];

export function CekNabrakApp() {
  const [activeTab, setActiveTab] = useState<NavTab>("overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);

  const [dataset, setDataset] = useState<ParsedDataset | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  const [selectedSupervisorId, setSelectedSupervisorId] = useState<string>("");
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [filter, setFilter] = useState<CalendarFilterState>(
    DEFAULT_CALENDAR_FILTER
  );
  const [externalActivities, setExternalActivities] = useState<
    ExternalActivity[]
  >([]);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [hydrated, setHydrated] = useState(false);

  // Hydrate user preferences & non-PII external activities safely on client
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const savedTheme = localStorage.getItem(STORAGE_THEME_KEY);
        if (savedTheme === "dark" || savedTheme === "light") {
          setTheme(savedTheme);
        } else if (
          window.matchMedia &&
          window.matchMedia("(prefers-color-scheme: dark)").matches
        ) {
          setTheme("dark");
        }

        const savedSettings = localStorage.getItem(STORAGE_SETTINGS_KEY);
        if (savedSettings) {
          const parsed = JSON.parse(savedSettings) as Partial<AppSettings>;
          setSettings({
            regularHonor:
              typeof parsed.regularHonor === "number"
                ? parsed.regularHonor
                : DEFAULT_SETTINGS.regularHonor,
            internationalHonor:
              typeof parsed.internationalHonor === "number"
                ? parsed.internationalHonor
                : DEFAULT_SETTINGS.internationalHonor,
            excludeHiddenRows:
              typeof parsed.excludeHiddenRows === "boolean"
                ? parsed.excludeHiddenRows
                : DEFAULT_SETTINGS.excludeHiddenRows,
            deduplicateExactRows:
              typeof parsed.deduplicateExactRows === "boolean"
                ? parsed.deduplicateExactRows
                : DEFAULT_SETTINGS.deduplicateExactRows,
          });
        }

        const savedExt = localStorage.getItem(STORAGE_EXTERNAL_KEY);
        if (savedExt) {
          const parsedExt = JSON.parse(savedExt) as ExternalActivity[];
          if (Array.isArray(parsedExt)) {
            setExternalActivities(parsedExt);
          }
        }
      } catch {
        // Ignore malformed localStorage gracefully
      } finally {
        setHydrated(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    try {
      localStorage.setItem(STORAGE_THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(
        STORAGE_EXTERNAL_KEY,
        JSON.stringify(externalActivities)
      );
    } catch {
      // ignore
    }
  }, [externalActivities, hydrated]);

  // Derived data (memoized — ZERO re-parsing on filter/tab/settings change!)
  const activeSessions = useMemo(
    () => (dataset ? getActiveSessions(dataset, settings) : []),
    [dataset, settings]
  );

  const period = useMemo(
    () => getDatasetDatePeriod(activeSessions),
    [activeSessions]
  );

  const analytics = useMemo(() => {
    if (!dataset) return null;
    return computeAllSupervisorsAnalytics(dataset, activeSessions, settings);
  }, [dataset, activeSessions, settings]);

  const selectedSupervisor = useMemo(() => {
    if (!analytics || !selectedSupervisorId) return null;
    return analytics.recaps.find((r) => r.id === selectedSupervisorId) ?? null;
  }, [analytics, selectedSupervisorId]);

  const personalWithExternal = useMemo(() => {
    if (!selectedSupervisorId) return null;
    return buildPersonalSchedule(
      activeSessions,
      selectedSupervisorId,
      externalActivities,
      settings,
      true
    );
  }, [activeSessions, selectedSupervisorId, externalActivities, settings]);

  const personalExternalConflicts = useMemo(() => {
    if (!personalWithExternal) return [];
    return personalWithExternal.conflicts.filter((c) => c.kind !== "exam-exam");
  }, [personalWithExternal]);

  const handleFileSelected = useCallback(async (file: File) => {
    setIsParsing(true);
    setParseError(null);
    try {
      const parsed = await parseScheduleFile(file);
      const active = getActiveSessions(parsed, DEFAULT_SETTINGS);
      const newPeriod = getDatasetDatePeriod(active);

      setDataset(parsed);
      setSelectedSupervisorId("");
      setFilter({
        ...DEFAULT_CALENDAR_FILTER,
        customStartDate: newPeriod.startDateIso || "",
        customEndDate: newPeriod.endDateIso || "",
      });
      setUploadModalOpen(false);
      setActiveTab("overview");
    } catch (err) {
      setParseError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat membaca file jadwal."
      );
    } finally {
      setIsParsing(false);
    }
  }, []);

  const handleLoadDemo = useCallback(() => {
    setParseError(null);
    const demo = createDemoDataset();
    const active = getActiveSessions(demo, settings);
    const demoPeriod = getDatasetDatePeriod(active);

    setDataset(demo);
    // Pre-select Raka Pratama so demo users can immediately explore the calendar too
    setSelectedSupervisorId(demo.directory[0]?.id || "");
    setFilter({
      ...DEFAULT_CALENDAR_FILTER,
      customStartDate: demoPeriod.startDateIso || "",
      customEndDate: demoPeriod.endDateIso || "",
    });
    setUploadModalOpen(false);
    setActiveTab("overview");
  }, [settings]);

  const handleOpenSupervisorCalendar = useCallback((id: string) => {
    setSelectedSupervisorId(id);
    setActiveTab("schedule");
    setMobileNavOpen(false);
  }, []);

  const handleAddExternal = useCallback(
    (payload: Omit<ExternalActivity, "id">) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setExternalActivities((prev) => [...prev, { id, ...payload }]);
    },
    []
  );

  const handleUpdateExternal = useCallback((updated: ExternalActivity) => {
    setExternalActivities((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
  }, []);

  const handleDeleteExternal = useCallback((id: string) => {
    setExternalActivities((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const activeNavMeta =
    NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];

  const showOnboarding = !dataset && activeTab !== "settings" && activeTab !== "external";

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Navy Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 flex-col border-r border-slate-800/80 bg-[#0b162c] text-slate-100 lg:flex">
        <SidebarContent
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          conflictCount={analytics?.globalStats.supervisorsWithConflicts ?? 0}
          externalCount={externalActivities.length}
          hasDataset={Boolean(dataset)}
        />
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileNavOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-[#0b162c] text-slate-100 shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Tutup menu navigasi"
              className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
            <SidebarContent
              activeTab={activeTab}
              onSelectTab={(tab) => {
                setActiveTab(tab);
                setMobileNavOpen(false);
              }}
              conflictCount={
                analytics?.globalStats.supervisorsWithConflicts ?? 0
              }
              externalCount={externalActivities.length}
              hasDataset={Boolean(dataset)}
            />
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Utility Header */}
        <header className="no-print sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur-md sm:px-6 dark:border-slate-800 dark:bg-[#0d1527]/90">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Buka menu navigasi"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-extrabold tracking-tight text-slate-900 sm:text-lg dark:text-white">
                {activeNavMeta.label}
              </h1>
              <p className="hidden truncate text-xs text-slate-500 sm:block dark:text-slate-400">
                {activeNavMeta.description}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {dataset && (
              <div className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs md:flex dark:border-slate-700 dark:bg-slate-900/80">
                <FileSpreadsheet className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                <span className="max-w-[180px] truncate font-medium text-slate-700 dark:text-slate-200">
                  {dataset.fileName}
                </span>
                <span className="rounded bg-blue-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                  {activeSessions.length} sesi
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setParseError(null);
                setUploadModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700"
            >
              <Upload className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {dataset ? "Ganti File" : "Upload Jadwal"}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                setTheme((prev) => (prev === "light" ? "dark" : "light"))
              }
              aria-label="Ganti mode terang atau gelap"
              className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>
        </header>

        {/* Workspace Body */}
        <main className="print-full-width mx-auto w-full max-w-[1600px] flex-1 px-4 py-5 sm:px-6 sm:py-6">
          {showOnboarding ? (
            <div className="mx-auto max-w-4xl py-6 sm:py-10">
              <div className="mb-8 text-center">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-bold text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/60 dark:text-blue-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Client-Side UAS Scheduling Dashboard
                </div>
                <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
                  Cek Nabrak UAS
                </h2>
                <p className="mx-auto mt-2.5 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-400">
                  Petakan jadwal mengawas UAS multi-minggu pada kalender tanggal
                  aktual, deteksi jadwal bentrok secara otomatis untuk seluruh
                  pengawas, dan hitung estimasi honor kelas Reguler &amp; INT dalam
                  hitungan detik.
                </p>
              </div>

              <UploadZone
                onFileSelected={handleFileSelected}
                onLoadDemo={handleLoadDemo}
                isLoading={isParsing}
                error={parseError}
              />
            </div>
          ) : (
            <>
              {activeTab === "overview" && dataset && analytics && (
                <OverviewView
                  dataset={dataset}
                  stats={analytics.globalStats}
                  recaps={analytics.recaps}
                  settings={settings}
                  selectedSupervisorId={selectedSupervisorId}
                  onSelectSupervisor={setSelectedSupervisorId}
                  onNavigate={setActiveTab}
                />
              )}

              {activeTab === "schedule" && dataset && analytics && (
                <MyScheduleView
                  sessions={activeSessions}
                  datasetDates={period.allDates}
                  weeks={period.weeks}
                  recaps={analytics.recaps}
                  selectedSupervisorId={selectedSupervisorId}
                  onSelectSupervisor={setSelectedSupervisorId}
                  externalActivities={externalActivities}
                  settings={settings}
                  filter={filter}
                  onFilterChange={setFilter}
                  onNavigateExternal={() => setActiveTab("external")}
                />
              )}

              {activeTab === "conflicts" && dataset && analytics && (
                <ConflictsView
                  conflictReports={analytics.conflictReports}
                  personalExternalConflicts={personalExternalConflicts}
                  selectedSupervisorName={selectedSupervisor?.name ?? null}
                  onOpenSupervisorCalendar={handleOpenSupervisorCalendar}
                />
              )}

              {activeTab === "external" && (
                <ExternalActivitiesView
                  activities={externalActivities}
                  datasetDates={period.allDates}
                  personalConflicts={personalWithExternal?.conflicts ?? []}
                  selectedSupervisorName={selectedSupervisor?.name ?? null}
                  onAdd={handleAddExternal}
                  onUpdate={handleUpdateExternal}
                  onDelete={handleDeleteExternal}
                  onResetAll={() => setExternalActivities([])}
                />
              )}

              {activeTab === "recap" && dataset && analytics && (
                <RecapView
                  recaps={analytics.recaps}
                  onOpenSupervisorCalendar={handleOpenSupervisorCalendar}
                />
              )}

              {activeTab === "settings" && (
                <SettingsView
                  settings={settings}
                  onSettingsChange={setSettings}
                  theme={theme}
                  onThemeChange={setTheme}
                  dataset={dataset}
                  onOpenUploadModal={() => {
                    setParseError(null);
                    setUploadModalOpen(true);
                  }}
                  onLoadDemo={handleLoadDemo}
                  onClearDataset={() => {
                    setDataset(null);
                    setSelectedSupervisorId("");
                    setActiveTab("overview");
                  }}
                />
              )}
            </>
          )}
        </main>

        {/* Footer */}
        <footer className="no-print border-t border-slate-200 bg-white/70 px-6 py-3.5 text-xs text-slate-500 dark:border-slate-800 dark:bg-[#0d1527]/70 dark:text-slate-400">
          <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              Created by Athila Ramdani Saputra
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px]">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              Pemrosesan 100% client-side • Data pribadi tidak dikirim ke server
            </span>
          </div>
        </footer>
      </div>

      {/* Upload / Replace File Modal */}
      {uploadModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Unggah File Jadwal"
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => !isParsing && setUploadModalOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-[#10182b]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Unggah File Jadwal UAS
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Mendukung file CSV (delimiter titik koma/koma) dan Excel
                  (.xlsx / .xls).
                </p>
              </div>
              <button
                type="button"
                disabled={isParsing}
                onClick={() => setUploadModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <UploadZone
              onFileSelected={handleFileSelected}
              onLoadDemo={handleLoadDemo}
              isLoading={isParsing}
              error={parseError}
              compact
            />
          </div>
        </div>
      )}
    </div>
  );
}

function SidebarContent({
  activeTab,
  onSelectTab,
  conflictCount,
  externalCount,
  hasDataset,
}: {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  conflictCount: number;
  externalCount: number;
  hasDataset: boolean;
}) {
  return (
    <div className="flex h-full flex-col">
      {/* Brand Logo */}
      <div className="flex h-16 items-center gap-3 border-b border-white/10 px-5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
          <CalendarDays className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-extrabold tracking-tight text-white">
            Cek Nabrak UAS
          </p>
          <p className="truncate font-mono text-[10px] font-medium text-blue-300/90">
            SCHEDULING SUITE v2
          </p>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Menu Utama">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          const disabled =
            !hasDataset &&
            item.id !== "overview" &&
            item.id !== "external" &&
            item.id !== "settings";

          return (
            <button
              key={item.id}
              type="button"
              disabled={disabled}
              onClick={() => onSelectTab(item.id)}
              className={cn(
                "flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition",
                active
                  ? "bg-blue-600 text-white shadow-sm"
                  : disabled
                    ? "cursor-not-allowed text-slate-500/70"
                    : "text-slate-300 hover:bg-white/8 hover:text-white"
              )}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className="h-4.5 w-4.5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>

              {item.id === "conflicts" && conflictCount > 0 && (
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 font-mono text-[10px] font-bold",
                    active
                      ? "bg-white/20 text-white"
                      : "bg-red-500/90 text-white"
                  )}
                >
                  {conflictCount}
                </span>
              )}

              {item.id === "external" && externalCount > 0 && (
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 font-mono text-[10px] font-bold",
                    active
                      ? "bg-white/20 text-white"
                      : "bg-violet-500/80 text-white"
                  )}
                >
                  {externalCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Sidebar Footer */}
      <div className="border-t border-white/10 p-4 text-[11px] text-slate-400">
        <div className="rounded-xl bg-white/5 p-3">
          <p className="font-semibold text-slate-200">Privasi Terjaga</p>
          <p className="mt-0.5 leading-relaxed text-slate-400">
            Data jadwal diproses lokal di browser Anda. Tanpa backend &amp; tanpa
            database.
          </p>
        </div>
        <p className="mt-3 text-center text-[11px] text-slate-400">
          Created by{" "}
          <span className="font-semibold text-slate-200">
            Athila Ramdani Saputra
          </span>
        </p>
      </div>
    </div>
  );
}
