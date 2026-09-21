"use client";

import dynamic from "next/dynamic";
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useState,
} from "react";
import type {
  GlobePoint,
  GlobePolygon,
} from "@/components/vision/GlobeView";
import { MapLegend } from "@/components/vision/MapLegend";
import { LiveBadge } from "@/components/vision/LiveBadge";
import { fetchEarthquakes } from "@/lib/vision/api";
import { MAP_SUBTITLE } from "@/lib/vision/constants";
import {
  earthquakeColor,
  escapeHtml,
  formatEarthquakeTime,
  formatNumber,
} from "@/lib/vision/helpers";
import type { EarthquakeEvent, FeedItem } from "@/lib/vision/types";
import { Globe, Flame, X } from "lucide-react";

// The globe relies on WebGL/`window`, so it must only load on the client.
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
  "font-family:system-ui,sans-serif;background:#111827;color:#f3f4f6;border:1px solid rgba(255,255,255,0.12);border-radius:8px;padding:10px;max-width:260px;box-shadow:0 10px 30px rgba(0,0,0,0.6)";

function newsTooltip(country: string, items: FeedItem[]): string {
  const heads = items
    .slice(0, 3)
    .map(
      (f) =>
        `<div style="font-size:11.5px;color:#d1d5db;line-height:1.35;margin-top:4px">\u2022 ${escapeHtml(
          f.title || ""
        )}</div>`
    )
    .join("");
  const more =
    items.length > 3
      ? `<div style="font-size:10px;color:#9ca3af;margin-top:6px">+${
          items.length - 3
        } more \u00b7 click to filter</div>`
      : `<div style="font-size:10px;color:#9ca3af;margin-top:6px">click to filter</div>`;
  return `<div style="${tipShell}">
    <div style="font-size:12px;font-weight:700;color:#10b981">${escapeHtml(
      country
    )}</div>
    <div style="font-size:10px;color:#0ea5e9;margin-top:2px;font-weight:600">${items.length} stories</div>
    ${heads}${more}
  </div>`;
}

function quakeTooltip(eq: EarthquakeEvent, color: string): string {
  return `<div style="${tipShell}">
    <div style="display:flex;align-items:center;gap:6px">
      <span style="background:${color};color:#000;font-weight:800;font-size:11px;border-radius:4px;padding:2px 6px">M ${(
        eq.magnitude ?? 0
      ).toFixed(1)}</span>
      <span style="font-size:12px;font-weight:600">${escapeHtml(
        eq.place || "Unknown location"
      )}</span>
    </div>
    <div style="font-size:10px;color:#9ca3af;margin-top:4px">${escapeHtml(
      formatEarthquakeTime(eq.time)
    )}</div>
  </div>`;
}

type Selection =
  | { kind: "news"; country: string; items: FeedItem[] }
  | { kind: "quake"; eq: EarthquakeEvent }
  | null;

export interface HazardMapHandle {
  refresh: () => Promise<void>;
}

interface HazardMapProps {
  feeds: FeedItem[] | null;
  feedsError: boolean;
  feedsLoading: boolean;
  refreshing?: boolean;
  selectedCountry?: string | null;
  onCountrySelect?: (country: string | null) => void;
  onMinImportanceChange?: (imp: number) => void;
}

export const HazardMap = forwardRef<HazardMapHandle, HazardMapProps>(
  function HazardMap(
    {
      feeds,
      feedsError,
      feedsLoading,
      refreshing = false,
      selectedCountry = null,
      onCountrySelect,
      onMinImportanceChange,
    },
    ref
  ) {
    const [earthquakes, setEarthquakes] = useState<EarthquakeEvent[]>([]);
    const [quakeError, setQuakeError] = useState(false);
    const [countryFeatures, setCountryFeatures] = useState<
      Map<string, unknown>
    >(() => new Map());
    const [selection, setSelection] = useState<Selection>(null);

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

    const loadEarthquakes = useCallback(async () => {
      try {
        setEarthquakes(await fetchEarthquakes());
        setQuakeError(false);
      } catch (err) {
        console.error(err);
        setEarthquakes([]);
        setQuakeError(true);
      }
    }, []);

    useEffect(() => {
      loadEarthquakes();
    }, [loadEarthquakes]);

    useImperativeHandle(
      ref,
      () => ({ refresh: () => loadEarthquakes() }),
      [loadEarthquakes]
    );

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
          0.7,
          0.25 + Math.log2(count + 1) * 0.1 + maxImportance * 0.04
        );

        result.push({
          feature,
          country,
          count,
          altitude: 0.012,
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
            radius: Math.min(0.7, 0.18 + Math.max(0, mag - 4) * 0.08),
            altitude: 0.01 + Math.max(0, mag - 4) * 0.012,
            label: quakeTooltip(eq, color),
            payload: eq,
          };
        });
    }, [earthquakes]);

    const handlePolygonClick = useCallback(
      (p: GlobePolygon) => {
        setSelection({
          kind: "news",
          country: p.country,
          items: (p.payload as FeedItem[]) ?? [],
        });
        onCountrySelect?.(p.country);
      },
      [onCountrySelect]
    );

    const handlePointClick = useCallback(
      (p: GlobePoint) => {
        setSelection({ kind: "quake", eq: p.payload as EarthquakeEvent });
        onCountrySelect?.(null);
      },
      [onCountrySelect]
    );

    const handleGlobeClick = useCallback(() => {
      setSelection(null);
      onCountrySelect?.(null);
    }, [onCountrySelect]);

    const storyCount = polygons.reduce((sum, p) => sum + p.count, 0);
    const quakeCount = points.length;

    const geoLoading = countryFeatures.size === 0;
    const hasError = feedsError && quakeError;
    const mapLive = !hasError && (storyCount > 0 || quakeCount > 0);
    const mapPulsing =
      mapLive && (feedsLoading || refreshing || geoLoading);

    return (
      <section className="vision-card overflow-hidden mb-5">
        {/* Header Bar */}
        <div className="flex items-center justify-between gap-3 p-4 border-b border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <Globe className="w-4 h-4 text-emerald-400 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-white m-0">
                Global Live Globe
              </h2>
              <p className="text-xs text-gray-400 m-0 leading-tight">
                {MAP_SUBTITLE}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {selectedCountry && (
              <button
                type="button"
                onClick={() => onCountrySelect?.(null)}
                className="text-xs text-gray-300 bg-gray-800 hover:bg-gray-700 px-2.5 py-1 rounded-md border border-white/10 flex items-center gap-1 cursor-pointer transition-colors"
              >
                <span>Filter: {selectedCountry}</span>
                <X className="w-3 h-3 text-gray-400" />
              </button>
            )}

            <LiveBadge active={mapLive} pulsing={mapPulsing} />
            <span className="text-xs text-gray-300 font-mono bg-gray-900 border border-white/10 px-2.5 py-0.5 rounded-full">
              {storyCount + quakeCount} Nodes
            </span>
          </div>
        </div>

        {/* WebGL Globe Container */}
        <div className="relative h-[460px] max-[640px]:h-[360px] w-full bg-[#070a11] overflow-hidden">
          <GlobeView
            polygons={polygons}
            points={points}
            onPolygonClick={handlePolygonClick}
            onPointClick={handlePointClick}
            onGlobeClick={handleGlobeClick}
            selectedCountry={selectedCountry}
          />

          {geoLoading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 z-50 bg-gray-950/80 backdrop-blur-sm">
              <div className="w-8 h-8 border-2 border-transparent border-t-emerald-400 rounded-full animate-spin" />
              <div className="text-xs font-medium text-gray-300">
                Loading 3D Globe Data...
              </div>
            </div>
          )}

          {selection ? (
            <DetailPanel
              selection={selection}
              onClose={() => setSelection(null)}
            />
          ) : null}

          <MapLegend />
        </div>

        {/* Footer Status */}
        <div className="flex items-center justify-between p-3 px-4 text-xs text-gray-400 border-t border-white/10 bg-gray-900/50">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>
              Mapped {storyCount} country stories & {quakeCount} seismic events
            </span>
          </div>
          <span className="text-[11px] text-gray-500 hidden sm:inline">
            USGS 24h Feed Stream
          </span>
        </div>
      </section>
    );
  }
);

function DetailPanel({
  selection,
  onClose,
}: {
  selection: NonNullable<Selection>;
  onClose: () => void;
}) {
  const panelCls =
    "absolute top-3 right-3 z-50 w-[300px] max-[640px]:w-[calc(100%-1.5rem)] max-h-[calc(100%-1.5rem)] overflow-y-auto rounded-lg border border-white/10 bg-gray-900/95 backdrop-blur-md shadow-2xl";

  if (selection.kind === "quake") {
    const eq = selection.eq;
    const mag = eq.magnitude ?? 0;
    const color = earthquakeColor(mag);

    return (
      <div className={panelCls}>
        <PanelHeader onClose={onClose}>
          <span
            className="inline-flex items-center justify-center px-2 py-0.5 rounded text-xs font-bold text-gray-950"
            style={{ background: color }}
          >
            M {mag.toFixed(1)}
          </span>
          <span className="text-xs font-semibold text-white leading-snug flex-1 truncate">
            {eq.place || "Seismic Event"}
          </span>
        </PanelHeader>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs m-0 p-3">
          <PanelRow label="Magnitude" value={`M ${mag.toFixed(1)}`} />
          <PanelRow label="Time" value={formatEarthquakeTime(eq.time)} />
          <PanelRow label="Coordinates" value={`${eq.coordinates?.[1]?.toFixed(2)}, ${eq.coordinates?.[0]?.toFixed(2)}`} />
        </dl>
      </div>
    );
  }

  const { country, items } = selection;
  return (
    <div className={panelCls}>
      <PanelHeader onClose={onClose}>
        <span className="px-2 py-0.5 rounded text-xs font-bold text-gray-950 bg-emerald-400">
          {items.length}
        </span>
        <span className="text-xs font-semibold text-white leading-snug flex-1 truncate">
          {country}
        </span>
      </PanelHeader>
      <div className="p-2 space-y-1.5">
        {items.slice(0, 10).map((f, i) => (
          <a
            key={`${f.link}-${i}`}
            href={f.link}
            target="_blank"
            rel="noopener noreferrer"
            className="block p-2 rounded-md hover:bg-gray-800/60 no-underline transition-colors group"
          >
            <div className="flex items-center gap-1.5 mb-1 text-[10px] text-gray-400">
              <span className="text-emerald-400 font-semibold">{f.source}</span>
              <span>• {f.category}</span>
            </div>
            <div className="text-xs font-medium text-gray-200 group-hover:text-emerald-400 leading-snug line-clamp-2">
              {f.title}
            </div>
          </a>
        ))}
      </div>
    </div>
  );
}

function PanelHeader({
  children,
  onClose,
}: {
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="flex items-center gap-2 p-3 border-b border-white/10 bg-gray-950 sticky top-0">
      {children}
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="shrink-0 text-gray-400 hover:text-white text-base leading-none cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

function PanelRow({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="text-gray-400 font-medium text-xs self-center">
        {label}
      </dt>
      <dd className="text-gray-200 m-0 text-xs">{value}</dd>
    </>
  );
}
