"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import Globe, { type GlobeMethods } from "react-globe.gl";

export interface GlobePolygon {
  feature: unknown;
  country: string;
  count: number;
  capColor: string;
  altitude: number;
  label: string;
  payload?: unknown;
}

export interface GlobePoint {
  lat: number;
  lng: number;
  color: string;
  radius: number;
  altitude: number;
  label: string;
  payload?: unknown;
}

export interface GlobeViewHandle {
  focusPoint: (lat: number, lng: number, altitude?: number) => void;
  resetView: () => void;
}

interface GlobeViewProps {
  polygons: GlobePolygon[];
  points: GlobePoint[];
  onPolygonClick?: (p: GlobePolygon) => void;
  onPointClick?: (p: GlobePoint) => void;
  onGlobeClick?: () => void;
  selectedCountry?: string | null;
  rotationPaused?: boolean;
}

const EARTH_DARK = "//unpkg.com/three-globe/example/img/earth-dark.jpg";
const EARTH_BUMP = "//unpkg.com/three-globe/example/img/earth-topology.png";
const DEFAULT_POV = { lat: 20, lng: 12, altitude: 2.35 };

const GlobeView = forwardRef<GlobeViewHandle, GlobeViewProps>(
  function GlobeView(
    {
      polygons,
      points,
      onPolygonClick,
      onPointClick,
      onGlobeClick,
      selectedCountry = null,
      rotationPaused = false,
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const globeRef = useRef<GlobeMethods | undefined>(undefined);
    const initializedRef = useRef(false);
    const [size, setSize] = useState({ width: 0, height: 0 });

    const setAutoRotate = (enabled: boolean) => {
      const controls = globeRef.current?.controls();
      if (controls) {
        controls.autoRotate = enabled && !rotationPaused;
      }
    };

    useImperativeHandle(
      ref,
      () => ({
        focusPoint(lat: number, lng: number, altitude = 1.55) {
          globeRef.current?.pointOfView({ lat, lng, altitude }, 850);
        },
        resetView() {
          globeRef.current?.pointOfView(DEFAULT_POV, 850);
        },
      }),
      []
    );

    // Track the container size so the WebGL canvas stays responsive.
    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;

      const measure = () =>
        setSize({ width: el.clientWidth, height: el.clientHeight });

      measure();
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }, []);

    // Initial camera position + gentle auto-rotation once the globe mounts.
    useEffect(() => {
      if (size.width === 0) return;
      const globe = globeRef.current;
      if (!globe) return;

      if (!initializedRef.current) {
        globe.pointOfView(DEFAULT_POV, 0);
        initializedRef.current = true;
      }

      const controls = globe.controls();
      if (controls) {
        controls.autoRotate = !rotationPaused;
        controls.autoRotateSpeed = 0.42;
        controls.enableZoom = true;
        controls.minDistance = 175;
        controls.maxDistance = 600;
      }
    }, [size.width, rotationPaused]);

    return (
      <div
        ref={containerRef}
        className="absolute inset-0"
        onPointerEnter={() => setAutoRotate(false)}
        onPointerLeave={() => setAutoRotate(true)}
      >
        {size.width > 0 && (
          <Globe
            ref={globeRef}
            width={size.width}
            height={size.height}
            backgroundColor="#04060b"
            globeImageUrl={EARTH_DARK}
            bumpImageUrl={EARTH_BUMP}
            showAtmosphere
            atmosphereColor="#38bdf8"
            atmosphereAltitude={0.18}
            ringsData={points.filter((p) => p.radius >= 0.35)}
            ringLat={(d: object) => (d as GlobePoint).lat}
            ringLng={(d: object) => (d as GlobePoint).lng}
            ringColor={(d: object) => () => (d as GlobePoint).color}
            ringMaxRadius={3.4}
            ringPropagationSpeed={1.6}
            ringRepeatPeriod={1800}
            // News choropleth
            polygonsData={polygons}
            polygonGeoJsonGeometry={(d) =>
              ((d as GlobePolygon).feature as { geometry: unknown })
                .geometry as never
            }
            polygonAltitude={(d) => {
              const poly = d as GlobePolygon;
              const selected =
                selectedCountry && poly.country === selectedCountry;
              return selected ? poly.altitude + 0.008 : poly.altitude;
            }}
            polygonCapColor={(d) => {
              const poly = d as GlobePolygon;
              if (selectedCountry && poly.country === selectedCountry) {
                return poly.capColor.replace(
                  /rgba\((\d+),(\d+),(\d+),([\d.]+)\)/,
                  (_, r, g, b) => `rgba(${r},${g},${b},0.9)`
                );
              }
              return poly.capColor;
            }}
            polygonSideColor={(d) => {
              const poly = d as GlobePolygon;
              return selectedCountry && poly.country === selectedCountry
                ? "rgba(56,189,248,0.45)"
                : "rgba(16,185,129,0.16)";
            }}
            polygonStrokeColor={(d) => {
              const poly = d as GlobePolygon;
              return selectedCountry && poly.country === selectedCountry
                ? "rgba(56,189,248,0.95)"
                : "rgba(34,197,94,0.55)";
            }}
            polygonLabel={(d) => (d as GlobePolygon).label}
            polygonsTransitionDuration={300}
            onPolygonClick={(d) => onPolygonClick?.(d as GlobePolygon)}
            // Earthquakes
            pointsData={points}
            pointLat={(d) => (d as GlobePoint).lat}
            pointLng={(d) => (d as GlobePoint).lng}
            pointColor={(d) => (d as GlobePoint).color}
            pointAltitude={(d) => (d as GlobePoint).altitude}
            pointRadius={(d) => (d as GlobePoint).radius}
            pointLabel={(d) => (d as GlobePoint).label}
            pointsMerge={false}
            pointsTransitionDuration={300}
            onPointClick={(d) => onPointClick?.(d as GlobePoint)}
            onGlobeClick={() => onGlobeClick?.()}
          />
        )}
      </div>
    );
  }
);

export default GlobeView;
