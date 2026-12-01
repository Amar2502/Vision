"use client";

import dynamic from "next/dynamic";
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  GlobePoint,
  GlobePolygon,
  GlobeViewHandle,
} from "@/components/vision/GlobeView";
import type { EarthquakeEvent, FeedItem } from "@/lib/vision/types";
import {
  earthquakeColor,
  escapeHtml,
  formatEarthquakeTime,
} from "@/lib/vision/helpers";
import { MapLegend } from "@/components/vision/MapLegend";
import {
  Bot,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  X,
  Activity,
  Compass,
  MapPin,
} from "lucide-react";

const GlobeView = dynamic(() => import("@/components/vision/GlobeView"), {
  ssr: false,
});

const COUNTRY_NAME_ALIASES: Record<string, string> = {
  "russian federation": "Russia",
  "korea republic of": "South Korea",
  "korea democratic people s republic of": "North Korea",
  "viet nam": "Vietnam",
  "syrian arab republic": "Syria",
  "iran islamic republic of": "Iran",
  "lao people s democratic republic": "Laos",
  "congo the democratic republic of the": "Democratic Republic of the Congo",
  congo: "Republic of the Congo",
  "tanzania united republic of": "Tanzania",
  "venezuela bolivarian republic of": "Venezuela",
  "moldova republic of": "Moldova",
  "bolivia plurinational state of": "Bolivia",
  "brunei darussalam": "Brunei",
  "united states": "United States of America",
  turkiye: "Turkey",
  "cote d ivoire": "Ivory Coast",
  "palestine state of": "Palestine",
  "palestine state": "Palestine",
  bahamas: "The Bahamas",
  "taiwan province of china": "Taiwan",
  "micronesia federated states of": "Federated States of Micronesia",
};

function normalizeCountryName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function lookupCountryFeature(
  name: string,
  featureMap: Map<string, unknown>
): unknown {
  const norm = normalizeCountryName(name);
  if (featureMap.has(norm)) return featureMap.get(norm);

  const alias = COUNTRY_NAME_ALIASES[norm];
  if (alias) {
    const aliasNorm = normalizeCountryName(alias);
    if (featureMap.has(aliasNorm)) return featureMap.get(aliasNorm);
  }

  const beforeComma = normalizeCountryName(name.split(",")[0]);
  if (beforeComma && featureMap.has(beforeComma)) {
    return featureMap.get(beforeComma);
  }

  return undefined;
}

const tipShell =
  "font-family:var(--font-inter),-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:rgba(6,10,19,0.94);color:#f8fafc;border:1px solid rgba(255,255,255,0.12);border-radius:10px;padding:10px 12px;max-width:280px;box-shadow:0 16px 36px rgba(0,0,0,0.85);backdrop-filter:blur(16px);";

function newsTooltip(country: string, items: FeedItem[]): string {
  const heads = items
    .slice(0, 3)
    .map(
      (f) =>
        `<div style="font-size:12px;color:#cbd5e1;line-height:1.4;margin-top:5px;font-weight:400">• ${escapeHtml(
          f.title || ""
        )}</div>`
    )
    .join("");
  const more =
    items.length > 3
      ? `<div style="font-size:11px;color:#38bdf8;margin-top:6px;font-weight:500">+${
          items.length - 3
        } more · click to filter</div>`
      : `<div style="font-size:11px;color:#38bdf8;margin-top:6px;font-weight:500">click to filter wire</div>`;

  return `<div style="${tipShell}">
    <div style="font-size:13px;font-weight:700;color:#f8fafc;text-transform:capitalize">${escapeHtml(
      country
    )}</div>
    <div style="font-size:11px;color:#38bdf8;margin-top:1px;font-weight:600">${items.length} dispatches</div>
    ${heads}${more}
  </div>`;
}

function quakeTooltip(eq: EarthquakeEvent, color: string): string {
  return `<div style="${tipShell}">
    <div style="display:flex;align-items:center;gap:8px">
      <span style="background:${color};color:#04060b;font-weight:800;font-size:11px;border-radius:4px;padding:2px 7px;font-family:monospace">M ${(
        eq.magnitude ?? 0
      ).toFixed(1)}</span>
      <span style="font-size:12px;font-weight:600">${escapeHtml(
        eq.place || "Unknown epicenter"
      )}</span>
    </div>
    <div style="font-size:11px;color:#94a3b8;margin-top:6px;font-family:monospace">${escapeHtml(
      formatEarthquakeTime(eq.time)
    )}</div>
  </div>`;
}

export interface GlobePanelHandle {
  focusEarthquake: (eq: EarthquakeEvent) => void;
  resetView: () => void;
}

interface GlobePanelProps {
  feeds: FeedItem[] | null;
  earthquakes: EarthquakeEvent[];
  selectedCountry: string | null;
  onCountrySelect: (country: string | null) => void;
  onAskPrompt?: (prompt: string) => void;
  fullscreen?: boolean;
  onToggleFullscreen?: () => void;
}

export const GlobePanel = forwardRef<GlobePanelHandle, GlobePanelProps>(
  function GlobePanel(
    {
      feeds,
      earthquakes,
      selectedCountry,
      onCountrySelect,
      onAskPrompt,
      fullscreen = false,
      onToggleFullscreen,
    },
    ref
  ) {
    const globeViewRef = useRef<GlobeViewHandle | null>(null);
    const [countryFeatures, setCountryFeatures] = useState<Map<string, unknown>>(
      () => new Map()
    );
    const [selectedPoint, setSelectedPoint] = useState<EarthquakeEvent | null>(
      null
    );
    const [rotationPaused, setRotationPaused] = useState(false);
    const [showSeismic, setShowSeismic] = useState(true);

    useImperativeHandle(
      ref,
      () => ({
        focusEarthquake(eq: EarthquakeEvent) {
          setSelectedPoint(eq);
          setShowSeismic(true);
          if (eq.coordinates && eq.coordinates.length >= 2) {
            globeViewRef.current?.focusPoint(
              eq.coordinates[1],
              eq.coordinates[0],
              1.45
            );
          }
        },
        resetView() {
          globeViewRef.current?.resetView();
        },
      }),
      []
    );

    useEffect(() => {
      let cancelled = false;
      fetch("/custom.geo.json")
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.json();
        })
        .then((geo) => {
          if (cancelled) return;
          const map = new Map<string, unknown>();
          for (const feature of geo.features ?? []) {
            const name = feature?.properties?.name;
            if (name) map.set(normalizeCountryName(name), feature);
          }
          setCountryFeatures(map);
        })
        .catch((err) => {
          console.error("Failed to load country boundaries", err);
        });
      return () => {
        cancelled = true;
      };
    }, []);

    const polygons = useMemo<GlobePolygon[]>(() => {
      if (countryFeatures.size === 0 || !feeds) return [];

      const groups = new Map<string, FeedItem[]>();
      for (const item of feeds) {
        const countries = Array.isArray(item.country)
          ? item.country.filter(Boolean)
          : [];
        if (countries.length === 0) continue;

        for (const country of countries) {
          const existing = groups.get(country);
          if (existing) existing.push(item);
          else groups.set(country, [item]);
        }
      }

      const result: GlobePolygon[] = [];
      groups.forEach((items, country) => {
        const feature = lookupCountryFeature(country, countryFeatures);
        if (!feature) return;

        const count = items.length;
        const maxImportance = Math.max(
          ...items.map((item) => item.importance ?? 0)
        );
        const intensity = Math.min(
          0.82,
          0.26 + Math.log2(count + 1) * 0.12 + maxImportance * 0.05
        );

        result.push({
          feature,
          country,
          count,
          altitude: 0.015,
          capColor: `rgba(16,185,129,${intensity.toFixed(3)})`,
          label: newsTooltip(country, items),
          payload: items,
        });
      });
      return result;
    }, [feeds, countryFeatures]);

    const topHotspots = useMemo(() => {
      return [...polygons]
        .sort((a, b) => b.count - a.count)
        .slice(0, 4)
        .map((p) => ({ country: p.country, count: p.count }));
    }, [polygons]);

    const selectedCountryCount = useMemo(() => {
      if (!selectedCountry || !feeds) return 0;
      return feeds.filter((f) => f.country?.includes(selectedCountry)).length;
    }, [feeds, selectedCountry]);

    const points = useMemo<GlobePoint[]>(() => {
      if (!showSeismic) return [];
      return earthquakes
        .filter((eq) => eq.coordinates && eq.coordinates.length >= 2)
        .map((eq) => {
          const mag = eq.magnitude ?? 0;
          const color = earthquakeColor(mag);
          return {
            lat: eq.coordinates[1],
            lng: eq.coordinates[0],
            color,
            radius: Math.min(0.8, 0.22 + Math.max(0, mag - 4) * 0.1),
            altitude: 0.012 + Math.max(0, mag - 4) * 0.015,
            label: quakeTooltip(eq, color),
            payload: eq,
          };
        });
    }, [earthquakes, showSeismic]);

    const handlePolygonClick = useCallback(
      (p: GlobePolygon) => {
        onCountrySelect(p.country);
        setSelectedPoint(null);
      },
      [onCountrySelect]
    );

    const handlePointClick = useCallback((p: GlobePoint) => {
      const eq = p.payload as EarthquakeEvent;
      setSelectedPoint(eq);
      globeViewRef.current?.focusPoint(p.lat, p.lng, 1.5);
    }, []);

    const handleGlobeClick = useCallback(() => {
      onCountrySelect(null);
      setSelectedPoint(null);
    }, [onCountrySelect]);

    return (
      <div className="relative w-full h-full bg-[#04060b] overflow-hidden select-none">
        {/* Subtle Spatial Radial Backdrop */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 vision-radial-glow z-0"
        />

        {/* Floating Top-Left Target / Hotspot HUD */}
        <div className="absolute top-3.5 left-3.5 z-20 flex flex-col gap-2 max-w-[calc(100%-8.5rem)]">
          {/* Active Country Focus Card */}
          {selectedCountry && (
            <div className="glass-hud rounded-xl px-3 py-2 flex items-center gap-2.5 border-sky-500/35">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-display text-xs font-bold text-white capitalize truncate">
                    {selectedCountry}
                  </span>
                  <span className="text-[10px] font-mono text-sky-300 shrink-0">
                    {selectedCountryCount} signals
                  </span>
                </div>
              </div>
              {onAskPrompt && (
                <button
                  type="button"
                  onClick={() =>
                    onAskPrompt(
                      `Provide a strategic intelligence briefing on recent developments in ${selectedCountry}.`
                    )
                  }
                  className="ml-1 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-500/18 hover:bg-sky-500/28 border border-sky-500/35 text-sky-200 text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
                >
                  <Bot className="w-3 h-3 text-sky-400" />
                  <span>Brief</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onCountrySelect(null)}
                aria-label="Clear country selection"
                className="text-slate-400 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Active Earthquake Epicenter Card */}
          {selectedPoint && (
            <div className="glass-hud rounded-xl p-2.5 border-amber-500/35 space-y-1.5 max-w-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono font-bold text-[11px] bg-amber-500/20 text-amber-300 border border-amber-500/35 px-1.5 py-0.5 rounded shrink-0">
                    M {selectedPoint.magnitude?.toFixed(1)}
                  </span>
                  <span className="text-xs font-semibold text-white truncate">
                    {selectedPoint.place}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPoint(null)}
                  aria-label="Dismiss earthquake"
                  className="text-slate-400 hover:text-white cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Compass className="w-3 h-3 text-amber-400" />
                  {selectedPoint.coordinates?.[1]?.toFixed(2)}°,{" "}
                  {selectedPoint.coordinates?.[0]?.toFixed(2)}°
                </span>
                {onAskPrompt && (
                  <button
                    type="button"
                    onClick={() =>
                      onAskPrompt(
                        `Analyze seismic hazard and regional infrastructure impact for the M${selectedPoint.magnitude?.toFixed(1)} earthquake near ${selectedPoint.place}.`
                      )
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/18 hover:bg-amber-500/28 border border-amber-500/30 text-amber-200 font-sans text-[11px] font-semibold cursor-pointer transition-colors"
                  >
                    <Bot className="w-3 h-3" />
                    <span>Analyze Impact</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Quick Hotspot Chips when nothing selected */}
          {!selectedCountry && !selectedPoint && topHotspots.length > 0 && (
            <div className="hidden sm:flex items-center flex-wrap gap-1.5">
              {topHotspots.map((h) => (
                <button
                  key={h.country}
                  type="button"
                  onClick={() => onCountrySelect(h.country)}
                  className="glass-hud px-2.5 py-1 rounded-full text-[11px] text-slate-300 hover:text-white hover:border-sky-500/40 inline-flex items-center gap-1.5 transition-all cursor-pointer capitalize"
                >
                  <MapPin className="w-2.5 h-2.5 text-emerald-400" />
                  <span>{h.country}</span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {h.count}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Floating Top-Right Telemetry & Camera Controls */}
        <div className="absolute top-3.5 right-3.5 z-20 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowSeismic((prev) => !prev)}
            title={showSeismic ? "Hide Seismic Layer" : "Show Seismic Layer"}
            aria-label={showSeismic ? "Hide Seismic Layer" : "Show Seismic Layer"}
            className={`h-8 px-2.5 rounded-full backdrop-blur-md border text-[11px] font-mono flex items-center gap-1.5 transition-colors cursor-pointer ${
              showSeismic
                ? "bg-amber-500/15 border-amber-500/35 text-amber-300"
                : "bg-[#080d18]/80 border-white/[0.08] text-slate-400 hover:text-slate-200"
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{earthquakes.length}</span>
          </button>

          <button
            type="button"
            onClick={() => setRotationPaused((prev) => !prev)}
            title={rotationPaused ? "Resume Orbit" : "Pause Orbit"}
            aria-label={rotationPaused ? "Resume Orbit" : "Pause Orbit"}
            className="w-8 h-8 rounded-full bg-[#080d18]/80 hover:bg-white/[0.1] border border-white/[0.08] text-slate-300 hover:text-white backdrop-blur-md flex items-center justify-center transition-colors cursor-pointer"
          >
            {rotationPaused ? (
              <Play className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Pause className="w-3.5 h-3.5 text-slate-300" />
            )}
          </button>

          <button
            type="button"
            onClick={() => globeViewRef.current?.resetView()}
            title="Reset Orbit Camera"
            aria-label="Reset Orbit Camera"
            className="w-8 h-8 rounded-full bg-[#080d18]/80 hover:bg-white/[0.1] border border-white/[0.08] text-slate-300 hover:text-white backdrop-blur-md flex items-center justify-center transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-300" />
          </button>

          {onToggleFullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              title={fullscreen ? "Return to Command Split" : "Expand Full Earth"}
              aria-label={
                fullscreen ? "Return to Command Split" : "Expand Full Earth"
              }
              className="w-8 h-8 rounded-full bg-[#080d18]/80 hover:bg-white/[0.1] border border-white/[0.08] text-slate-300 hover:text-white backdrop-blur-md flex items-center justify-center transition-colors cursor-pointer"
            >
              {fullscreen ? (
                <Minimize2 className="w-3.5 h-3.5 text-sky-400" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5 text-sky-400" />
              )}
            </button>
          )}
        </div>

        {/* WebGL 3D Globe */}
        <GlobeView
          ref={globeViewRef}
          polygons={polygons}
          points={points}
          onPolygonClick={handlePolygonClick}
          onPointClick={handlePointClick}
          onGlobeClick={handleGlobeClick}
          selectedCountry={selectedCountry}
          rotationPaused={rotationPaused}
        />

        {/* Floating Legend */}
        <MapLegend />
      </div>
    );
  }
);
