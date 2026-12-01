"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type {
  EarthquakeEvent,
  FeedItem,
  WorkspaceView,
} from "@/lib/vision/types";
import {
  Search,
  Bot,
  Radar,
  Newspaper,
  Globe2,
  Tv,
  Sparkles,
  Flame,
  RotateCcw,
  Activity,
  MapPin,
  Layers,
  CornerDownLeft,
} from "lucide-react";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  feeds: FeedItem[] | null;
  earthquakes: EarthquakeEvent[];
  onViewChange: (view: WorkspaceView) => void;
  onCountrySelect: (country: string | null) => void;
  onCategorySelect: (cat: string) => void;
  onFocusEarthquake: (eq: EarthquakeEvent) => void;
  onMinImportanceChange: (imp: number) => void;
  onResetFilters: () => void;
  onAskCopilot: (prompt: string) => void;
}

export function CommandPalette({
  open,
  onClose,
  feeds,
  earthquakes,
  onViewChange,
  onCountrySelect,
  onCategorySelect,
  onFocusEarthquake,
  onMinImportanceChange,
  onResetFilters,
  onAskCopilot,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const categories = useMemo(() => {
    if (!feeds) return [];
    const counts = new Map<string, number>();
    for (const f of feeds) {
      const c = f.category || "Uncategorized";
      counts.set(c, (counts.get(c) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);
  }, [feeds]);

  const countries = useMemo(() => {
    if (!feeds) return [];
    const counts = new Map<string, number>();
    for (const f of feeds) {
      if (Array.isArray(f.country)) {
        for (const c of f.country) {
          if (c) counts.set(c, (counts.get(c) ?? 0) + 1);
        }
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12);
  }, [feeds]);

  if (!open) return null;

  const q = query.trim().toLowerCase();

  const matchingCategories = categories.filter(
    ([cat]) => !q || cat.toLowerCase().includes(q)
  );
  const matchingCountries = countries.filter(
    ([c]) => !q || c.toLowerCase().includes(q)
  );
  const matchingQuakes = earthquakes
    .filter((eq) => !q || eq.place.toLowerCase().includes(q))
    .slice(0, 4);

  const allViews: {
    id: WorkspaceView;
    label: string;
    hint: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: "split", label: "Switch to Command Center", hint: "1", icon: Radar },
    { id: "feed", label: "Switch to Editorial Wire", hint: "2", icon: Newspaper },
    { id: "globe", label: "Switch to 3D Earth Stage", hint: "3", icon: Globe2 },
    { id: "videos", label: "Switch to Broadcast Studio", hint: "4", icon: Tv },
    { id: "analyst", label: "Open Full Analyst Studio", hint: "5", icon: Sparkles },
  ];
  const views = allViews.filter((v) => !q || v.label.toLowerCase().includes(q));

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-start justify-center pt-[12vh] px-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
    >
      <div
        className="w-full max-w-xl rounded-2xl glass-hud overflow-hidden shadow-2xl border border-white/[0.12]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Header */}
        <div className="flex items-center gap-3 px-4 h-12 border-b border-white/[0.08]">
          <Search className="w-4 h-4 text-sky-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && query.trim()) {
                e.preventDefault();
                onAskCopilot(query.trim());
                onClose();
              }
            }}
            placeholder="Jump to region, sector, earthquake, or ask Vision Copilot..."
            className="flex-1 bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
          />
          <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/[0.06] text-slate-400 border border-white/[0.08]">
            ESC
          </kbd>
        </div>

        {/* Results */}
        <div className="max-h-[60vh] overflow-y-auto p-2 space-y-3">
          {/* Direct Copilot Prompt */}
          {query.trim() && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                Vision AI Copilot
              </div>
              <button
                type="button"
                onClick={() => {
                  onAskCopilot(query.trim());
                  onClose();
                }}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-sky-500/12 hover:bg-sky-500/20 border border-sky-500/30 text-left text-xs text-sky-100 cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Bot className="w-4 h-4 text-sky-400 shrink-0" />
                  <span className="truncate">
                    Ask Copilot: <strong className="text-white">&ldquo;{query.trim()}&rdquo;</strong>
                  </span>
                </span>
                <CornerDownLeft className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              </button>
            </div>
          )}

          {/* Workspaces & Threat Quick Actions */}
          {views.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                Workspace &amp; Signals
              </div>
              <div className="space-y-0.5">
                {views.map((v) => {
                  const Icon = v.icon;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        onViewChange(v.id);
                        onClose();
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-white/[0.06] text-xs text-slate-200 cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="w-3.5 h-3.5 text-sky-400" />
                        <span>{v.label}</span>
                      </span>
                      <kbd className="text-[10px] font-mono text-slate-500">
                        {v.hint}
                      </kbd>
                    </button>
                  );
                })}
                {!q && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onMinImportanceChange(4);
                        onClose();
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-white/[0.06] text-xs text-rose-300 cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-2.5">
                        <Flame className="w-3.5 h-3.5 text-rose-400" />
                        <span>Filter High-Priority Dispatches (Threat 4+)</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onResetFilters();
                        onClose();
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-white/[0.06] text-xs text-slate-400 cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-2.5">
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset All Filters</span>
                      </span>
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Matching Regions */}
          {matchingCountries.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                Regions
              </div>
              <div className="flex flex-wrap gap-1.5 px-2.5 py-1">
                {matchingCountries.map(([country, count]) => (
                  <button
                    key={country}
                    type="button"
                    onClick={() => {
                      onCountrySelect(country);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.05] hover:bg-sky-500/20 border border-white/[0.08] hover:border-sky-500/35 text-xs text-slate-200 capitalize cursor-pointer transition-colors"
                  >
                    <MapPin className="w-3 h-3 text-sky-400" />
                    <span>{country}</span>
                    <span className="text-[10px] font-mono text-slate-500">
                      {count}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Matching Sectors */}
          {matchingCategories.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                Sectors
              </div>
              <div className="space-y-0.5">
                {matchingCategories.slice(0, 5).map(([cat, count]) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      onCategorySelect(cat);
                      onClose();
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-white/[0.06] text-xs text-slate-200 cursor-pointer transition-colors"
                  >
                    <span className="flex items-center gap-2.5">
                      <Layers className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{cat}</span>
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">
                      {count}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Matching Earthquakes */}
          {matchingQuakes.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                Active Seismic Epicenters
              </div>
              <div className="space-y-0.5">
                {matchingQuakes.map((eq, idx) => (
                  <button
                    key={`${eq.place}-${idx}`}
                    type="button"
                    onClick={() => {
                      onFocusEarthquake(eq);
                      onClose();
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-white/[0.06] text-xs text-slate-200 cursor-pointer transition-colors"
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Activity className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="truncate">{eq.place}</span>
                    </span>
                    <span className="text-[11px] font-mono font-bold text-amber-300 shrink-0">
                      M {eq.magnitude.toFixed(1)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
