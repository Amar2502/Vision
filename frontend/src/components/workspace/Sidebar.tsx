"use client";

import { useMemo } from "react";
import type { EarthquakeEvent, FeedItem } from "@/lib/vision/types";
import {
  Flame,
  Layers,
  X,
  RotateCcw,
  Crosshair,
  ShieldAlert,
  SlidersHorizontal,
} from "lucide-react";
import { formatEarthquakeTime, earthquakeColor } from "@/lib/vision/helpers";

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  feeds: FeedItem[] | null;
  earthquakes: EarthquakeEvent[];
  selectedCategory: string;
  onCategorySelect: (cat: string) => void;
  selectedCountry: string | null;
  onCountrySelect: (country: string | null) => void;
  minImportance: number;
  onMinImportanceChange: (imp: number) => void;
  onFocusEarthquake?: (eq: EarthquakeEvent) => void;
}

export function Sidebar({
  open,
  onClose,
  feeds,
  earthquakes,
  selectedCategory,
  onCategorySelect,
  selectedCountry,
  onCountrySelect,
  minImportance,
  onMinImportanceChange,
  onFocusEarthquake,
}: SidebarProps) {
  const categoryStats = useMemo(() => {
    if (!feeds || feeds.length === 0) return [];
    const map = new Map<string, number>();
    for (const f of feeds) {
      const cat = f.category || "Uncategorized";
      map.set(cat, (map.get(cat) ?? 0) + 1);
    }
    const total = feeds.length;
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([cat, count]) => ({
        cat,
        count,
        pct: Math.round((count / total) * 100),
      }));
  }, [feeds]);

  const topCountries = useMemo(() => {
    if (!feeds) return [];
    const map = new Map<string, number>();
    for (const f of feeds) {
      if (Array.isArray(f.country)) {
        for (const c of f.country) {
          if (c) map.set(c, (map.get(c) ?? 0) + 1);
        }
      }
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 14);
  }, [feeds]);

  const highThreatCount = useMemo(
    () => (feeds ? feeds.filter((f) => (f.importance ?? 0) >= 4).length : 0),
    [feeds]
  );

  const elevatedCount = useMemo(
    () => (feeds ? feeds.filter((f) => (f.importance ?? 0) >= 3).length : 0),
    [feeds]
  );

  const hasActiveFilters = Boolean(
    selectedCategory || selectedCountry || minImportance > 0
  );

  if (!open) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs z-30"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Floating Glass Signal Matrix Sheet */}
      <aside
        aria-label="Signal Filter Matrix"
        className="fixed inset-y-0 left-0 md:left-14 z-40 w-80 max-w-[88vw] bg-[#060a13]/95 backdrop-blur-2xl border-r border-white/[0.08] shadow-2xl flex flex-col text-slate-200 select-none"
      >
        {/* Header */}
        <div className="h-12 px-4 border-b border-white/[0.06] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" />
            <span className="font-display text-xs font-bold tracking-wider uppercase text-white">
              Signal Matrix
            </span>
          </div>
          <div className="flex items-center gap-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  onCategorySelect("");
                  onCountrySelect(null);
                  onMinImportanceChange(0);
                }}
                className="text-[11px] text-rose-400 hover:text-rose-300 inline-flex items-center gap-1 cursor-pointer font-medium"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Filter Matrix"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Matrix */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* Threat Tiers */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
              Threat Threshold
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => onMinImportanceChange(0)}
                className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                  minImportance === 0
                    ? "bg-white/[0.08] border-white/[0.16] text-white"
                    : "bg-[#0b101b] border-white/[0.05] text-slate-400 hover:text-slate-200"
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-sky-400 mb-1" />
                <div className="text-[11px] font-semibold">All</div>
                <div className="text-[10px] font-mono text-slate-500">
                  {feeds?.length ?? 0}
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  onMinImportanceChange(minImportance === 3 ? 0 : 3)
                }
                className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                  minImportance === 3
                    ? "bg-amber-500/15 border-amber-500/35 text-amber-200"
                    : "bg-[#0b101b] border-white/[0.05] text-slate-400 hover:text-slate-200"
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5 text-amber-400 mb-1" />
                <div className="text-[11px] font-semibold">3+ Elev</div>
                <div className="text-[10px] font-mono text-amber-400/80">
                  {elevatedCount}
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  onMinImportanceChange(minImportance >= 4 ? 0 : 4)
                }
                className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                  minImportance >= 4
                    ? "bg-rose-500/15 border-rose-500/35 text-rose-200"
                    : "bg-[#0b101b] border-white/[0.05] text-slate-400 hover:text-slate-200"
                }`}
              >
                <Flame className="w-3.5 h-3.5 text-rose-400 mb-1" />
                <div className="text-[11px] font-semibold">4+ Crit</div>
                <div className="text-[10px] font-mono text-rose-400/80">
                  {highThreatCount}
                </div>
              </button>
            </div>
          </div>

          {/* Sector Telemetry with Share Bars */}
          <div className="space-y-2 pt-3 border-t border-white/[0.06]">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
              Sectors
            </div>
            <div className="space-y-1">
              {categoryStats.map(({ cat, count, pct }) => {
                const isSelected = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => onCategorySelect(isSelected ? "" : cat)}
                    className={`w-full text-left px-2.5 py-2 rounded-xl border transition-all cursor-pointer space-y-1.5 ${
                      isSelected
                        ? "bg-sky-500/14 border-sky-500/35 text-white"
                        : "bg-[#0b101b]/70 border-white/[0.05] hover:border-white/[0.12] text-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium truncate">{cat}</span>
                      <span className="font-mono text-[11px] text-slate-400">
                        {count}
                      </span>
                    </div>
                    <div className="h-1 w-full rounded-full bg-white/[0.06] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isSelected ? "bg-sky-400" : "bg-sky-400/45"
                        }`}
                        style={{ width: `${Math.max(4, pct)}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Regions */}
          {topCountries.length > 0 && (
            <div className="space-y-2 pt-3 border-t border-white/[0.06]">
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                Active Regions
              </div>
              <div className="flex flex-wrap gap-1.5">
                {topCountries.map(([country, count]) => {
                  const isSelected = selectedCountry === country;
                  return (
                    <button
                      key={country}
                      type="button"
                      onClick={() =>
                        onCountrySelect(isSelected ? null : country)
                      }
                      className={`text-[11px] px-2.5 py-1 rounded-full border transition-all cursor-pointer flex items-center gap-1.5 ${
                        isSelected
                          ? "bg-sky-500/20 text-sky-200 border-sky-500/40 font-semibold"
                          : "bg-[#0b101b] text-slate-400 border-white/[0.06] hover:border-white/[0.16] hover:text-slate-200"
                      }`}
                    >
                      <span className="capitalize">{country}</span>
                      <span className="text-[10px] text-slate-500 font-mono">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* USGS Seismic Sensors */}
          {earthquakes.length > 0 && (
            <div className="space-y-2 pt-3 border-t border-white/[0.06]">
              <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-slate-500">
                <span>USGS Seismic Sensors</span>
                <span>{earthquakes.length}</span>
              </div>
              <div className="space-y-1.5">
                {earthquakes.slice(0, 10).map((eq, i) => {
                  const mag = eq.magnitude ?? 0;
                  const color = earthquakeColor(mag);
                  return (
                    <button
                      key={`${eq.place}-${eq.time}-${i}`}
                      type="button"
                      onClick={() => {
                        onFocusEarthquake?.(eq);
                        onClose();
                      }}
                      className="w-full text-left p-2.5 rounded-xl bg-[#0b101b] hover:bg-white/[0.05] border border-white/[0.05] hover:border-amber-500/35 transition-all cursor-pointer group"
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span
                          className="text-[10px] font-bold px-1.5 py-0.5 rounded text-slate-950 font-mono"
                          style={{ background: color }}
                        >
                          M {mag.toFixed(1)}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] text-slate-500 font-mono">
                            {formatEarthquakeTime(eq.time)}
                          </span>
                          <Crosshair className="w-3 h-3 text-slate-600 group-hover:text-amber-400 transition-colors" />
                        </div>
                      </div>
                      <div className="text-xs text-slate-300 group-hover:text-amber-200 leading-snug line-clamp-1">
                        {eq.place}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
