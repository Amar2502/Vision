"use client";

import { useEffect, useState } from "react";
import type { WorkspaceView } from "@/lib/vision/types";
import {
  Search,
  RefreshCw,
  Bot,
  X,
  Command,
  SlidersHorizontal,
  Flame,
} from "lucide-react";

interface AppHeaderProps {
  currentView: WorkspaceView;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onOpenCommandPalette: () => void;
  copilotOpen: boolean;
  onToggleCopilot: () => void;
  filtersOpen: boolean;
  onToggleFilters: () => void;
  activeFilterCount: number;
  minImportance: number;
  onMinImportanceChange: (imp: number) => void;
  refreshing: boolean;
  onRefresh: () => void;
  criticalCount: number;
}

const VIEW_TITLES: Record<WorkspaceView, string> = {
  split: "Command Center",
  feed: "Editorial Wire",
  globe: "3D Earth Stage",
  videos: "Broadcast Studio",
  analyst: "Analyst Studio",
};

export function AppHeader({
  currentView,
  searchQuery,
  onSearchChange,
  onOpenCommandPalette,
  copilotOpen,
  onToggleCopilot,
  onToggleFilters,
  activeFilterCount,
  minImportance,
  onMinImportanceChange,
  refreshing,
  onRefresh,
  criticalCount,
}: AppHeaderProps) {
  const [utcTime, setUtcTime] = useState("");

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setUtcTime(
        now.toISOString().slice(11, 19) + " UTC"
      );
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <header className="h-12 px-3 sm:px-4 border-b border-white/[0.06] bg-[#04060b]/95 backdrop-blur-xl flex items-center justify-between gap-3 shrink-0 z-30 select-none">
      {/* Left: Brand Emblem + View Breadcrumb + Live UTC Clock */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2.5 shrink-0">
          {/* Bespoke Vector Reticle Emblem */}
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-sky-400/20 to-sky-500/5 border border-sky-400/35 flex items-center justify-center shadow-[0_0_16px_rgba(56,189,248,0.16)]">
            <svg
              viewBox="0 0 24 24"
              className="w-4 h-4 text-sky-400"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <circle cx="12" cy="12" r="8.5" strokeOpacity="0.45" />
              <ellipse cx="12" cy="12" rx="4" ry="8.5" strokeOpacity="0.6" />
              <path d="M3.5 12h17" strokeOpacity="0.6" />
              <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
            </svg>
          </div>
          <span className="font-display font-bold tracking-[0.14em] text-sm text-white">
            VISION
          </span>
        </div>

        <span className="hidden sm:inline-block h-3.5 w-px bg-white/[0.08]" />

        <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400 truncate">
          <span className="text-slate-200 font-medium">
            {VIEW_TITLES[currentView]}
          </span>
        </div>

        {utcTime && (
          <div className="hidden xl:flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white/[0.03] border border-white/[0.06] text-[10px] font-mono text-slate-400 tabular-nums">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>{utcTime}</span>
          </div>
        )}
      </div>

      {/* Center: Quick Filter + ⌘K Command Trigger */}
      <div className="flex-1 max-w-md flex items-center gap-2">
        <div className="relative flex-1 flex items-center">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter live signal stream..."
            aria-label="Filter live signal stream"
            className="w-full h-8 pl-8 pr-20 rounded-lg bg-white/[0.04] hover:bg-white/[0.06] border border-white/[0.08] focus:border-sky-500/45 focus:bg-[#090f1d] text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none transition-all"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              className="absolute right-14 p-1 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={onOpenCommandPalette}
            title="Open Command Palette (Ctrl+K)"
            className="absolute right-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-[10px] font-mono text-slate-400 hover:text-slate-200 cursor-pointer transition-colors"
          >
            <Command className="w-2.5 h-2.5" />
            <span>K</span>
          </button>
        </div>
      </div>

      {/* Right: Threat Segment + Mobile Filters + Sync + Copilot */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* Mobile Filter Drawer Trigger */}
        <button
          type="button"
          onClick={onToggleFilters}
          aria-label="Toggle Signal Filters"
          className="md:hidden relative h-8 w-8 rounded-lg bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-slate-300 cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          {activeFilterCount > 0 && (
            <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-sky-400" />
          )}
        </button>

        {/* Threat Severity Segmented Pill */}
        <div
          className="hidden lg:flex items-center p-0.5 rounded-lg bg-white/[0.03] border border-white/[0.07] text-[11px] font-medium"
          role="group"
          aria-label="Threat severity filter"
        >
          <button
            type="button"
            onClick={() => onMinImportanceChange(0)}
            className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
              minImportance === 0
                ? "bg-white/[0.1] text-white"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => onMinImportanceChange(minImportance === 3 ? 0 : 3)}
            className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
              minImportance === 3
                ? "bg-amber-500/20 text-amber-200"
                : "text-slate-400 hover:text-amber-300"
            }`}
          >
            3+
          </button>
          <button
            type="button"
            onClick={() => onMinImportanceChange(minImportance >= 5 ? 0 : 5)}
            className={`px-2 py-1 rounded-md transition-colors cursor-pointer inline-flex items-center gap-1 ${
              minImportance >= 5
                ? "bg-rose-500/20 text-rose-200"
                : "text-slate-400 hover:text-rose-300"
            }`}
          >
            <Flame className="w-3 h-3 text-rose-400" />
            <span>{criticalCount}</span>
          </button>
        </div>

        {/* Refresh Feeds */}
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          title="Resync live streams & seismic feeds"
          aria-label="Refresh Feeds"
          className="h-8 w-8 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.07] text-slate-300 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-sky-400" : ""}`}
          />
        </button>

        {/* Ask Copilot Button */}
        {currentView !== "analyst" && (
          <button
            type="button"
            onClick={onToggleCopilot}
            title="Vision Copilot (C)"
            className={`h-8 px-2.5 sm:px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer border ${
              copilotOpen
                ? "bg-sky-500 text-slate-950 border-sky-400 shadow-[0_0_20px_rgba(56,189,248,0.28)]"
                : "bg-sky-500/12 hover:bg-sky-500/22 text-sky-300 border-sky-500/30"
            }`}
          >
            <Bot className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Copilot</span>
            <kbd
              className={`hidden xl:inline-block text-[9px] font-mono px-1 rounded ${
                copilotOpen
                  ? "bg-slate-950/20 text-slate-950"
                  : "bg-white/[0.08] text-sky-200"
              }`}
            >
              C
            </kbd>
          </button>
        )}
      </div>
    </header>
  );
}
