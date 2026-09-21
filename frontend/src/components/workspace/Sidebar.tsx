"use client";

import { useMemo, useState } from "react";
import type { EarthquakeEvent, FeedItem } from "@/lib/vision/types";
import {
  Flame,
  Layers,
  Activity,
  MapPin,
  ChevronRight,
  ChevronDown,
  X,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { formatEarthquakeTime, earthquakeColor } from "@/lib/vision/helpers";

interface SidebarProps {
  feeds: FeedItem[] | null;
  earthquakes: EarthquakeEvent[];
  selectedCategory: string;
  onCategorySelect: (cat: string) => void;
  selectedCountry: string | null;
  onCountrySelect: (country: string | null) => void;
  minImportance: number;
  onMinImportanceChange: (imp: number) => void;
  onFocusEarthquake?: (eq: EarthquakeEvent) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export function Sidebar({
  feeds,
  earthquakes,
  selectedCategory,
  onCategorySelect,
  selectedCountry,
  onCountrySelect,
  minImportance,
  onMinImportanceChange,
  onFocusEarthquake,
  collapsed,
  onToggleCollapse,
}: SidebarProps) {
  const [sectorsOpen, setSectorsOpen] = useState(true);
  const [countriesOpen, setCountriesOpen] = useState(true);
  const [seismicOpen, setSeismicOpen] = useState(false);

  // Compute category counts
  const categoryCounts = useMemo(() => {
    if (!feeds) return {};
    const map: Record<string, number> = {};
    for (const f of feeds) {
      const cat = f.category || "Uncategorized";
      map[cat] = (map[cat] || 0) + 1;
    }
    return map;
  }, [feeds]);

  // Compute top tagged countries
  const topCountries = useMemo(() => {
    if (!feeds) return [];
    const map: Record<string, number> = {};
    for (const f of feeds) {
      if (Array.isArray(f.country)) {
        for (const c of f.country) {
          if (c) map[c] = (map[c] || 0) + 1;
        }
      }
    }
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);
  }, [feeds]);

  const highThreatCount = useMemo(() => {
    if (!feeds) return 0;
    return feeds.filter((f) => (f.importance ?? 0) >= 4).length;
  }, [feeds]);

  const hasActiveFilters = Boolean(selectedCategory || selectedCountry || minImportance > 0);

  if (collapsed) {
    return (
      <aside className="w-12 border-r border-white/[0.06] bg-[#070a11] flex flex-col items-center py-3 gap-3 shrink-0 select-none">
        <button
          type="button"
          onClick={onToggleCollapse}
          title="Expand Navigator"
          className="w-8 h-8 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
        >
          <ChevronRight className="w-4 h-4 text-sky-400" />
        </button>

        <div className="w-6 h-px bg-white/[0.06]" />

        <button
          type="button"
          onClick={() => {
            onCategorySelect("");
            onMinImportanceChange(0);
            onCountrySelect(null);
          }}
          title="All Dispatches"
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
            !selectedCategory && minImportance === 0 && !selectedCountry
              ? "bg-sky-500/20 text-sky-300"
              : "text-slate-400 hover:bg-slate-800 hover:text-white"
          }`}
        >
          <Layers className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => onMinImportanceChange(minImportance >= 4 ? 0 : 4)}
          title="High Priority"
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
            minImportance >= 4
              ? "bg-rose-500/20 text-rose-300"
              : "text-slate-400 hover:bg-slate-800 hover:text-white"
          }`}
        >
          <Flame className="w-4 h-4 text-rose-400" />
        </button>

        <button
          type="button"
          onClick={() => setSeismicOpen(!seismicOpen)}
          title="Seismic Watch"
          className="w-8 h-8 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
        >
          <Activity className="w-4 h-4 text-amber-400" />
        </button>
      </aside>
    );
  }

  return (
    <aside className="w-64 border-r border-white/[0.06] bg-[#070a11]/95 flex flex-col shrink-0 select-none overflow-hidden text-slate-200">
      {/* Sidebar Top Header */}
      <div className="h-12 px-4 border-b border-white/[0.06] flex items-center justify-between text-slate-400 text-xs font-semibold tracking-wider uppercase">
        <span className="text-slate-300">Filters</span>
        <button
          type="button"
          onClick={onToggleCollapse}
          title="Collapse Sidebar"
          className="w-6 h-6 rounded hover:bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
        >
          <ChevronRight className="w-3.5 h-3.5 rotate-180" />
        </button>
      </div>

      {/* Scrollable Navigation Body */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        {/* Active Filters Pill Bar */}
        {hasActiveFilters && (
          <div className="p-2.5 rounded-lg bg-slate-900/60 border border-white/[0.08] space-y-2">
            <div className="text-[11px] font-semibold text-slate-400 flex items-center justify-between">
              <span>Active Filters</span>
              <button
                type="button"
                onClick={() => {
                  onCategorySelect("");
                  onCountrySelect(null);
                  onMinImportanceChange(0);
                }}
                className="text-[11px] text-rose-400 hover:text-rose-300 flex items-center gap-1 cursor-pointer font-medium"
              >
                <RotateCcw className="w-3 h-3" />
                Clear
              </button>
            </div>
            <div className="flex flex-wrap gap-1">
              {selectedCategory && (
                <span className="inline-flex items-center gap-1 text-[11px] bg-slate-800 text-slate-200 px-2 py-0.5 rounded-md border border-white/[0.08]">
                  {selectedCategory}
                  <X
                    className="w-3 h-3 cursor-pointer hover:text-rose-400"
                    onClick={() => onCategorySelect("")}
                  />
                </span>
              )}
              {selectedCountry && (
                <span className="inline-flex items-center gap-1 text-[11px] bg-sky-950/60 text-sky-200 px-2 py-0.5 rounded-md border border-sky-500/30">
                  {selectedCountry}
                  <X
                    className="w-3 h-3 cursor-pointer hover:text-rose-400"
                    onClick={() => onCountrySelect(null)}
                  />
                </span>
              )}
              {minImportance > 0 && (
                <span className="inline-flex items-center gap-1 text-[11px] bg-rose-950/60 text-rose-200 px-2 py-0.5 rounded-md border border-rose-500/30">
                  Threat ≥ {minImportance}
                  <X
                    className="w-3 h-3 cursor-pointer hover:text-rose-400"
                    onClick={() => onMinImportanceChange(0)}
                  />
                </span>
              )}
            </div>
          </div>
        )}

        {/* Primary Views (Clean & Compact) */}
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => {
              onCategorySelect("");
              onCountrySelect(null);
              onMinImportanceChange(0);
            }}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              !selectedCategory && !selectedCountry && minImportance === 0
                ? "bg-slate-800 text-white font-semibold"
                : "text-slate-400 hover:bg-slate-900/60 hover:text-slate-200"
            }`}
          >
            <span className="flex items-center gap-2">
              <Layers className="w-3.5 h-3.5 text-sky-400" />
              <span>All Dispatches</span>
            </span>
            <span className="text-xs text-slate-500 font-mono">
              {feeds?.length ?? 0}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onMinImportanceChange(minImportance >= 4 ? 0 : 4)}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              minImportance >= 4
                ? "bg-rose-500/15 text-rose-200 font-semibold"
                : "text-slate-400 hover:bg-slate-900/60 hover:text-slate-200"
            }`}
          >
            <span className="flex items-center gap-2">
              <Flame className="w-3.5 h-3.5 text-rose-400" />
              <span>High Priority (4+)</span>
            </span>
            {highThreatCount > 0 && (
              <span className="text-xs text-rose-400 font-mono font-medium">
                {highThreatCount}
              </span>
            )}
          </button>
        </div>

        {/* Sectors & Topics (Minimalist List) */}
        <div className="space-y-1 pt-2 border-t border-white/[0.06]">
          <button
            type="button"
            onClick={() => setSectorsOpen(!sectorsOpen)}
            className="w-full flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-200 py-1 cursor-pointer"
          >
            <span>Sectors</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${
                sectorsOpen ? "rotate-0" : "-rotate-90"
              }`}
            />
          </button>

          {sectorsOpen && (
            <div className="space-y-0.5 pt-0.5">
              {Object.entries(categoryCounts).map(([cat, count]) => {
                const isSelected = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => onCategorySelect(isSelected ? "" : cat)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-sky-500/15 text-sky-300 font-semibold"
                        : "text-slate-400 hover:text-slate-200 hover:bg-slate-900/50"
                    }`}
                  >
                    <span className="truncate">{cat}</span>
                    <span className="text-[11px] text-slate-500 font-mono">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Active Regions (Clean Minimal Wrap) */}
        {topCountries.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-white/[0.06]">
            <button
              type="button"
              onClick={() => setCountriesOpen(!countriesOpen)}
              className="w-full flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-200 py-1 cursor-pointer"
            >
              <span>Regions</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  countriesOpen ? "rotate-0" : "-rotate-90"
                }`}
              />
            </button>

            {countriesOpen && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {topCountries.map(([country, count]) => {
                  const isSelected = selectedCountry === country;
                  return (
                    <button
                      key={country}
                      type="button"
                      onClick={() => onCountrySelect(isSelected ? null : country)}
                      className={`text-xs px-2.5 py-1 rounded-full border transition-all cursor-pointer flex items-center gap-1.5 ${
                        isSelected
                          ? "bg-sky-500/20 text-sky-200 border-sky-500/40 font-semibold"
                          : "bg-slate-900/60 text-slate-400 border-white/[0.06] hover:border-slate-600 hover:text-slate-200"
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
            )}
          </div>
        )}

        {/* USGS Seismic Activity (Minimalist) */}
        {earthquakes.length > 0 && (
          <div className="space-y-1 pt-2 border-t border-white/[0.06]">
            <button
              type="button"
              onClick={() => setSeismicOpen(!seismicOpen)}
              className="w-full flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-200 py-1 cursor-pointer"
            >
              <span>Seismic Sensors ({earthquakes.length})</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  seismicOpen ? "rotate-0" : "-rotate-90"
                }`}
              />
            </button>

            {seismicOpen && (
              <div className="space-y-1 pt-1 max-h-48 overflow-y-auto">
                {earthquakes.slice(0, 8).map((eq, i) => {
                  const mag = eq.magnitude ?? 0;
                  const color = earthquakeColor(mag);
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => onFocusEarthquake?.(eq)}
                      className="w-full text-left p-2 rounded-lg bg-slate-900/40 hover:bg-slate-900 border border-white/[0.04] transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <span
                          className="text-[10px] font-bold px-1.5 py-0.2 rounded text-black font-mono"
                          style={{ background: color }}
                        >
                          M {mag.toFixed(1)}
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono">
                          {formatEarthquakeTime(eq.time)}
                        </span>
                      </div>
                      <div className="text-xs text-slate-300 group-hover:text-amber-300 leading-snug line-clamp-1">
                        {eq.place}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
