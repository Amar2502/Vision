"use client";

import dynamic from "next/dynamic";
import {
  useState,
  useMemo,
  useEffect,
  useCallback,
  forwardRef,
} from "react";
import type {
  GlobePoint,
  GlobePolygon,
} from "@/components/vision/GlobeView";
import type { EarthquakeEvent, FeedItem } from "@/lib/vision/types";
import {
  earthquakeColor,
  escapeHtml,
  formatEarthquakeTime,
} from "@/lib/vision/helpers";
import { MapLegend } from "@/components/vision/MapLegend";
import { Globe, X, MapPin, Maximize2, Minimize2, Crosshair, Radio } from "lucide-react";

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
  "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:rgba(9,13,22,0.92);color:#f8fafc;border:1px solid rgba(255,255,255,0.12);border-radius:10px;padding:10px 12px;max-width:280px;box-shadow:0 12px 32px rgba(0,0,0,0.8);backdrop-filter:blur(16px);";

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
      : `<div style="font-size:11px;color:#38bdf8;margin-top:6px;font-weight:500">click to filter feed</div>`;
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
      <span style="background:${color};color:#000;font-weight:900;font-size:12px;border-radius:4px;padding:2px 8px;font-family:monospace">M ${(
        eq.magnitude ?? 0
      ).toFixed(1)}</span>
      <span style="font-size:13px;font-weight:700">${escapeHtml(
        eq.place || "Unknown epicenter"
      )}</span>
    </div>
    <div style="font-size:11px;color:#94a3b8;margin-top:6px;font-family:monospace">${escapeHtml(
      formatEarthquakeTime(eq.time)
    )}</div>
  </div>`;
}

export interface GlobePanelHandle {
  focusCountry?: (country: string) => void;
}

interface GlobePanelProps {
  feeds: FeedItem[] | null;
  earthquakes: EarthquakeEvent[];
  selectedCountry: string | null;
  onCountrySelect: (country: string | null) => void;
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
      fullscreen = false,
      onToggleFullscreen,
    },
    ref
  ) {
    const [countryFeatures, setCountryFeatures] = useState<Map<string, unknown>>(
      () => new Map()
    );
    const [selectedPoint, setSelectedPoint] = useState<EarthquakeEvent | null>(
      null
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
          0.8,
          0.28 + Math.log2(count + 1) * 0.12 + maxImportance * 0.05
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

    const points = useMemo<GlobePoint[]>(() => {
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
    }, [earthquakes]);

    const handlePolygonClick = useCallback(
      (p: GlobePolygon) => {
        onCountrySelect(p.country);
        setSelectedPoint(null);
      },
      [onCountrySelect]
    );

    const handlePointClick = useCallback((p: GlobePoint) => {
      setSelectedPoint(p.payload as EarthquakeEvent);
    }, []);

    const handleGlobeClick = useCallback(() => {
      onCountrySelect(null);
      setSelectedPoint(null);
    }, [onCountrySelect]);

    return (
      <div className="relative w-full h-full bg-[#04070d] overflow-hidden select-none">
        {/* Floating Top Left Telemetry Badge */}
        <div className="absolute top-3.5 left-4 z-20 flex flex-col gap-1.5 pointer-events-auto">
          {selectedCountry && (
            <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-slate-950/80 border border-emerald-500/30 text-emerald-300 text-xs font-medium shadow-xl backdrop-blur-md">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="capitalize">{selectedCountry}</span>
              <button
                type="button"
                onClick={() => onCountrySelect(null)}
                className="ml-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {selectedPoint && (
            <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-slate-950/80 border border-amber-500/30 text-amber-300 text-xs font-medium shadow-xl backdrop-blur-md">
              <span className="font-mono font-bold text-[11px] bg-amber-500/20 px-1.5 py-0.2 rounded">
                M {selectedPoint.magnitude?.toFixed(1)}
              </span>
              <span className="truncate max-w-[180px] text-slate-300 text-xs">
                {selectedPoint.place}
              </span>
              <button
                type="button"
                onClick={() => setSelectedPoint(null)}
                className="ml-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Floating Top Right Controls */}
        <div className="absolute top-3.5 right-4 z-20 flex items-center gap-2">
          {onToggleFullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              title={fullscreen ? "Exit Fullscreen" : "Fullscreen Globe"}
              className="w-8 h-8 rounded-full bg-slate-950/70 hover:bg-slate-900 border border-white/[0.08] text-slate-300 hover:text-white backdrop-blur-md shadow-lg flex items-center justify-center transition-colors cursor-pointer"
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
          polygons={polygons}
          points={points}
          onPolygonClick={handlePolygonClick}
          onPointClick={handlePointClick}
          onGlobeClick={handleGlobeClick}
          selectedCountry={selectedCountry}
        />

        {/* Floating Legend */}
        <MapLegend />
      </div>
    );
  }
);
