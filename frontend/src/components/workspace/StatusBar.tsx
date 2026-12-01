"use client";

import { Activity, Database, Layers } from "lucide-react";

interface StatusBarProps {
  articleCount: number;
  filteredCount: number;
  earthquakeCount: number;
  loading: boolean;
  refreshing: boolean;
}

export function StatusBar({
  articleCount,
  filteredCount,
  earthquakeCount,
  loading,
  refreshing,
}: StatusBarProps) {
  const isFiltered = filteredCount !== articleCount;

  return (
    <footer className="hidden md:flex h-7 px-4 border-t border-white/[0.06] bg-[#04060b] items-center justify-between text-[10px] text-slate-500 font-mono shrink-0 select-none">
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-1.5 text-slate-300">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              refreshing || loading
                ? "bg-amber-400 animate-ping"
                : "bg-emerald-400"
            }`}
          />
          <span>
            {refreshing ? "SYNCING" : loading ? "STREAMING" : "CONNECTED"}
          </span>
        </div>

        <span className="flex items-center gap-1.5">
          <Layers className="w-3 h-3 text-slate-600" />
          <span>
            {isFiltered
              ? `${filteredCount} / ${articleCount} signals`
              : `${articleCount} signals`}
          </span>
        </span>

        <span className="flex items-center gap-1.5">
          <Activity className="w-3 h-3 text-amber-400/75" />
          <span>{earthquakeCount} USGS seismic</span>
        </span>
      </div>

      <div className="flex items-center gap-4">
        <span className="hidden lg:inline-flex items-center gap-1.5">
          <Database className="w-3 h-3 text-sky-400/75" />
          <span>Hybrid FTS5 + Qdrant · LangGraph CRAG</span>
        </span>
        <span className="text-slate-600">
          ⌘K Command · 1–5 Views · F Filters · C Copilot
        </span>
      </div>
    </footer>
  );
}
