"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import type * as CesiumNS from "cesium";
import { lunarisApi } from "@/lib/api/client";
import { LUNAR_RADIUS_M, normalizeLonEast180 } from "@/lib/lunar/coordinates";
import type { GlobeMode, SelectedCellTarget } from "@/stores/workspaceStore";
import type { SpatialBoulderFeature, VisualizationLayerDescriptor } from "@/types/lunaris";

let cesiumLoadPromise: Promise<typeof CesiumNS> | null = null;

function ensureCesiumLoaded(): Promise<typeof CesiumNS> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("CesiumJS requires a browser environment."));
  }
  const win = window as unknown as {
    Cesium?: typeof CesiumNS;
    CESIUM_BASE_URL?: string;
  };
  win.CESIUM_BASE_URL = "/cesium";

  if (win.Cesium) {
    return Promise.resolve(win.Cesium);
  }

  if (!document.querySelector('link[data-lunaris-cesium-css="1"]')) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "/cesium/Widgets/widgets.css";
    link.dataset.lunarisCesiumCss = "1";
    document.head.appendChild(link);
  }

  if (!cesiumLoadPromise) {
    cesiumLoadPromise = new Promise<typeof CesiumNS>((resolve, reject) => {
      const finish = () => {
        if (win.Cesium) {
          resolve(win.Cesium);
        } else {
          cesiumLoadPromise = null;
          reject(new Error("Cesium global did not initialize after loading /cesium/Cesium.js"));
        }
      };

      const existing = document.querySelector<HTMLScriptElement>('script[data-lunaris-cesium-js="1"]');
      if (existing) {
        existing.addEventListener("load", finish, { once: true });
        existing.addEventListener(
          "error",
          () => {
            cesiumLoadPromise = null;
            reject(new Error("Failed to load /cesium/Cesium.js"));
          },
          { once: true }
        );
        return;
      }

      const script = document.createElement("script");
      script.src = "/cesium/Cesium.js";
      script.async = true;
      script.dataset.lunarisCesiumJs = "1";
      script.onload = finish;
      script.onerror = () => {
        cesiumLoadPromise = null;
        reject(new Error("Failed to load /cesium/Cesium.js"));
      };
      document.head.appendChild(script);
    });
  }

  return cesiumLoadPromise;
}

function createNeutralLunarBaseCanvas(): HTMLCanvasElement {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0.0, "#121722");
  grad.addColorStop(0.5, "#19202e");
  grad.addColorStop(1.0, "#10151f");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle deterministic crater-like albedo variation (explicitly neutral non-scientific context)
  for (let i = 0; i < 90; i++) {
    const cx = ((i * 197) % 1000) * (w / 1000);
    const cy = ((i * 313) % 500) * (h / 500);
    const r = 6 + (i % 18);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.025)" : "rgba(0,0,0,0.08)";
    ctx.fill();
  }

  // Subtle planetocentric graticule every 30 deg
  ctx.strokeStyle = "rgba(66, 217, 245, 0.14)";
  ctx.lineWidth = 1;
  for (let lon = -180; lon <= 180; lon += 30) {
    const x = ((lon + 180) / 360) * w;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const y = ((90 - lat) / 180) * h;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  return canvas;
}

export interface LunarCesiumViewerProps {
  analysisId: string | null;
  layers: VisualizationLayerDescriptor[];
  enabledLayers: Record<string, boolean>;
  layerOpacities: Record<string, number>;
  boulders: SpatialBoulderFeature[];
  selectedBoulderId: string | null;
  hoveredBoulderId: string | null;
  showPolygons: boolean;
  showCentroids: boolean;
  globeMode: GlobeMode;
  cameraCommand: { kind: string; seq: number } | null;
  activeInspectLayerId: string;
  onSelectBoulder: (boulderId: string | null) => void;
  onSelectCell: (cell: SelectedCellTarget) => void;
  onCameraChange: (readout: { lonDeg: number | null; latDeg: number | null; altitudeM: number | null }) => void;
}

const ORDERED_RASTER_LAYERS = [
  "orthomosaic",
  "dem_elevation",
  "terrain_slope",
  "observation_coverage",
  "boulder_density",
  "rock_abundance",
  "physical_diameter",
  "obstacle_occupancy",
  "obstacle_clearance",
  "visibility_proxy",
  "detectability_status",
  "mission_compatibility",
  "unknown_reason_mask",
  "hazard_classification",
];

export default function LunarCesiumViewer({
  analysisId,
  layers,
  enabledLayers,
  layerOpacities,
  boulders,
  selectedBoulderId,
  hoveredBoulderId,
  showPolygons,
  showCentroids,
  globeMode,
  cameraCommand,
  activeInspectLayerId,
  onSelectBoulder,
  onSelectCell,
  onCameraChange,
}: LunarCesiumViewerProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const cesiumRef = useRef<typeof CesiumNS | null>(null);
  const moonEllipsoidRef = useRef<CesiumNS.Ellipsoid | null>(null);
  const viewerRef = useRef<CesiumNS.Viewer | null>(null);
  const rasterLayersMapRef = useRef<Map<string, CesiumNS.ImageryLayer>>(new Map());
  const overlayDataSourceRef = useRef<CesiumNS.CustomDataSource | null>(null);
  const layersRef = useRef(layers);
  const activeInspectRef = useRef(activeInspectLayerId);
  const [cesiumReady, setCesiumReady] = useState(false);
  const [cesiumLoadError, setCesiumLoadError] = useState<string | null>(null);

  layersRef.current = layers;
  activeInspectRef.current = activeInspectLayerId;

  const orthoLayer = useMemo(() => layers.find((l) => l.layer_id === "orthomosaic"), [layers]);
  const boundsLonLat = useMemo<[number, number, number, number]>(
    () => orthoLayer?.bounds_lonlat_deg ?? [30.762821, 20.182466, 30.780508, 20.199087],
    [orthoLayer?.bounds_lonlat_deg]
  );

  // Initialize CesiumJS Viewer strictly client-side with offline Moon Ellipsoid (R = 1,737,400 m)
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let cancelled = false;
    let teardown: (() => void) | null = null;
    const layerMap = rasterLayersMapRef.current;

    void ensureCesiumLoaded()
      .then((Cesium) => {
        if (cancelled || !hostRef.current) return;

        // Spherical Moon reference ellipsoid (IAU_2015:30100, R = 1,737,400 m) — NEVER WGS84!
        const MOON_ELLIPSOID = new Cesium.Ellipsoid(LUNAR_RADIUS_M, LUNAR_RADIUS_M, LUNAR_RADIUS_M);
        cesiumRef.current = Cesium;
        moonEllipsoidRef.current = MOON_ELLIPSOID;
        Cesium.Ion.defaultAccessToken = "";

        const creditDiv = document.createElement("div");
        creditDiv.style.display = "none";

        const viewer = new Cesium.Viewer(host, {
          globe: new Cesium.Globe(MOON_ELLIPSOID),
          mapProjection: new Cesium.GeographicProjection(MOON_ELLIPSOID),
          baseLayer: false,
          baseLayerPicker: false,
          geocoder: false,
          homeButton: false,
          infoBox: false,
          selectionIndicator: false,
          sceneModePicker: false,
          timeline: false,
          animation: false,
          navigationHelpButton: false,
          fullscreenButton: false,
          creditContainer: creditDiv,
          skyBox: false,
          skyAtmosphere: false,
          requestRenderMode: false,
        });

        viewer.scene.backgroundColor = Cesium.Color.fromCssColorString("#06090f");
        viewer.scene.globe.baseColor = Cesium.Color.fromCssColorString("#141923");
        viewer.scene.globe.enableLighting = false;

        // Neutral offline Moon reference graticule layer (zero internet fetches)
        const baseCanvas = createNeutralLunarBaseCanvas();
        const neutralProvider = new Cesium.SingleTileImageryProvider({
          url: baseCanvas.toDataURL("image/png"),
          tileWidth: baseCanvas.width,
          tileHeight: baseCanvas.height,
          ellipsoid: MOON_ELLIPSOID,
          rectangle: Cesium.Rectangle.MAX_VALUE,
        });
        viewer.imageryLayers.addImageryProvider(neutralProvider, 0);

        const ds = new Cesium.CustomDataSource("lunaris-boulders");
        void viewer.dataSources.add(ds);
        overlayDataSourceRef.current = ds;
        viewerRef.current = viewer;

        // Initial view directly above Taurus-Littrow Apollo 17 AOI
        viewer.camera.setView({
          destination: Cesium.Cartesian3.fromDegrees(30.771665, 20.190777, 2600, MOON_ELLIPSOID),
          orientation: { heading: 0, pitch: Cesium.Math.toRadians(-85), roll: 0 },
        });

        const handleCameraMove = () => {
          try {
            const carto = MOON_ELLIPSOID.cartesianToCartographic(viewer.camera.position);
            if (carto) {
              onCameraChange({
                lonDeg: normalizeLonEast180(Cesium.Math.toDegrees(carto.longitude)),
                latDeg: Cesium.Math.toDegrees(carto.latitude),
                altitudeM: carto.height,
              });
            }
          } catch {
            // Ignore transient move errors during teardown
          }
        };
        const removeMoveListener = viewer.camera.changed.addEventListener(handleCameraMove);
        handleCameraMove();

        const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
        handler.setInputAction((movement: { position: CesiumNS.Cartesian2 }) => {
          const picked = viewer.scene.pick(movement.position);
          if (Cesium.defined(picked) && picked?.id?.properties?.boulderId) {
            const bid = String(picked.id.properties.boulderId.getValue(Cesium.JulianDate.now()));
            onSelectBoulder(bid);
            return;
          }
          const ray = viewer.camera.getPickRay(movement.position);
          if (!ray) return;
          const cartesian = viewer.scene.globe.pick(ray, viewer.scene);
          if (!cartesian) return;
          const carto = MOON_ELLIPSOID.cartesianToCartographic(cartesian);
          if (!carto) return;
          const lonDeg = normalizeLonEast180(Cesium.Math.toDegrees(carto.longitude));
          const latDeg = Cesium.Math.toDegrees(carto.latitude);
          const ortho = layersRef.current.find((l) => l.layer_id === "orthomosaic");
          const b = ortho?.bounds_lonlat_deg;
          let col = 0;
          let row = 0;
          if (b && ortho) {
            const fx = (lonDeg - b[0]) / Math.max(1e-9, b[2] - b[0]);
            const fy = (b[3] - latDeg) / Math.max(1e-9, b[3] - b[1]);
            col = Math.max(0, Math.min(ortho.width_px - 1, Math.round(fx * ortho.width_px)));
            row = Math.max(0, Math.min(ortho.height_px - 1, Math.round(fy * ortho.height_px)));
          }
          onSelectCell({
            row,
            col,
            lonDeg,
            latDeg,
            pxX: col,
            pxY: row,
            layerId: activeInspectRef.current,
          });
        }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

        const resizeObserver = new ResizeObserver(() => {
          if (!viewer.isDestroyed()) {
            viewer.resize();
          }
        });
        resizeObserver.observe(host);

        setCesiumLoadError(null);
        setCesiumReady(true);

        teardown = () => {
          resizeObserver.disconnect();
          removeMoveListener();
          handler.destroy();
          layerMap.clear();
          overlayDataSourceRef.current = null;
          viewerRef.current = null;
          moonEllipsoidRef.current = null;
          cesiumRef.current = null;
          setCesiumReady(false);
          if (!viewer.isDestroyed()) {
            viewer.destroy();
          }
        };
      })
      .catch((err) => {
        if (!cancelled) {
          setCesiumLoadError(err instanceof Error ? err.message : "Failed to initialize CesiumJS globe");
        }
      });

    return () => {
      cancelled = true;
      teardown?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Synchronize registered raster overlays without touching camera state
  useEffect(() => {
    const Cesium = cesiumRef.current;
    const MOON_ELLIPSOID = moonEllipsoidRef.current;
    const viewer = viewerRef.current;
    if (!cesiumReady || !Cesium || !MOON_ELLIPSOID || !viewer || viewer.isDestroyed() || !analysisId) {
      return;
    }

    const existing = rasterLayersMapRef.current;
    for (const [, layerObj] of existing.entries()) {
      viewer.imageryLayers.remove(layerObj, true);
    }
    existing.clear();

    const layerById = new Map(layers.map((l) => [l.layer_id, l]));
    for (const lid of ORDERED_RASTER_LAYERS) {
      const desc = layerById.get(lid);
      if (!desc || !desc.bounds_lonlat_deg) continue;
      if (!enabledLayers[lid]) continue;
      if (
        desc.availability_status === "MISSING_REQUIRED_DATA" ||
        desc.availability_status === "NOT_AVAILABLE"
      ) {
        continue;
      }

      const [west, south, east, north] = desc.bounds_lonlat_deg;
      const previewUrl = lunarisApi.buildLayerPreviewUrl(analysisId, lid, {
        version: desc.artifact_version,
        opacity: 1.0,
        maxDim: 1024,
      });
      const provider = new Cesium.SingleTileImageryProvider({
        url: previewUrl,
        tileWidth: Math.min(1024, Math.max(64, desc.width_px)),
        tileHeight: Math.min(1024, Math.max(64, desc.height_px)),
        ellipsoid: MOON_ELLIPSOID,
        rectangle: Cesium.Rectangle.fromDegrees(west, south, east, north),
      });
      const imgLayer = viewer.imageryLayers.addImageryProvider(provider);
      imgLayer.alpha = layerOpacities[lid] ?? (lid === "orthomosaic" ? 1.0 : 0.65);
      // Categorical layers stay sharp when zoomed instead of blurring between discrete classes
      if (desc.raster_kind === "categorical" || desc.raster_kind === "bitmask") {
        imgLayer.minificationFilter = Cesium.TextureMinificationFilter.NEAREST;
        imgLayer.magnificationFilter = Cesium.TextureMagnificationFilter.NEAREST;
      }
      existing.set(lid, imgLayer);
    }
  }, [cesiumReady, analysisId, layers, enabledLayers, layerOpacities]);

  // Fast opacity-only updates without refetching textures
  useEffect(() => {
    for (const [lid, imgLayer] of rasterLayersMapRef.current.entries()) {
      imgLayer.alpha = layerOpacities[lid] ?? (lid === "orthomosaic" ? 1.0 : 0.65);
    }
  }, [layerOpacities]);

  // Render flat georeferenced boulder footprints (never fabricated extruded obstacle heights!)
  useEffect(() => {
    const Cesium = cesiumRef.current;
    const MOON_ELLIPSOID = moonEllipsoidRef.current;
    const ds = overlayDataSourceRef.current;
    if (!cesiumReady || !Cesium || !MOON_ELLIPSOID || !ds) return;
    ds.entities.removeAll();
    if (!showPolygons && !showCentroids) return;

    for (const feat of boulders) {
      const bid = feat.properties.boulder_id;
      const isSelected = bid === selectedBoulderId;
      const isHovered = bid === hoveredBoulderId;
      const strokeColor = isSelected
        ? Cesium.Color.fromCssColorString("#42D9F5")
        : isHovered
          ? Cesium.Color.fromCssColorString("#FFFFFF")
          : Cesium.Color.fromCssColorString("#F2D27F").withAlpha(0.88);
      const fillColor = isSelected
        ? Cesium.Color.fromCssColorString("#42D9F5").withAlpha(0.28)
        : Cesium.Color.fromCssColorString("#9275FF").withAlpha(0.14);

      if (showPolygons && feat.geometry?.type === "Polygon") {
        const rings = feat.geometry.coordinates as number[][][];
        const outer = rings[0];
        if (outer && outer.length >= 3) {
          const flatLonLat: number[] = [];
          for (const pt of outer) {
            flatLonLat.push(pt[0], pt[1]);
          }
          ds.entities.add({
            id: `poly_${bid}`,
            properties: new Cesium.PropertyBag({ boulderId: bid }),
            polygon: {
              hierarchy: Cesium.Cartesian3.fromDegreesArray(flatLonLat, MOON_ELLIPSOID),
              material: fillColor,
              outline: true,
              outlineColor: strokeColor,
              outlineWidth: isSelected ? 3 : 1.5,
              height: 0.4,
            },
          });
        }
      }

      const centroidLonLat: [number, number] | null = (() => {
        if (feat.properties.lunar_lon_lat_deg) return feat.properties.lunar_lon_lat_deg;
        if (feat.geometry?.type === "Point") {
          const coords = feat.geometry.coordinates as number[];
          if (Array.isArray(coords) && coords.length >= 2) return [coords[0], coords[1]];
        }
        if (feat.geometry?.type === "Polygon") {
          const outer = (feat.geometry.coordinates as number[][][])[0];
          if (outer && outer.length > 0) {
            let sx = 0;
            let sy = 0;
            for (const pt of outer) {
              sx += pt[0];
              sy += pt[1];
            }
            return [sx / outer.length, sy / outer.length];
          }
        }
        return null;
      })();

      if (showCentroids && centroidLonLat) {
        const [lon, lat] = centroidLonLat;
        ds.entities.add({
          id: `cent_${bid}`,
          position: Cesium.Cartesian3.fromDegrees(lon, lat, 0.8, MOON_ELLIPSOID),
          properties: new Cesium.PropertyBag({ boulderId: bid }),
          point: {
            pixelSize: isSelected ? 9 : 5,
            color: strokeColor,
            outlineColor: Cesium.Color.BLACK,
            outlineWidth: 1,
          },
        });
      }
    }
  }, [cesiumReady, boulders, selectedBoulderId, hoveredBoulderId, showPolygons, showCentroids]);

  // Purposeful camera navigation honoring prefers-reduced-motion
  useEffect(() => {
    const Cesium = cesiumRef.current;
    const MOON_ELLIPSOID = moonEllipsoidRef.current;
    const viewer = viewerRef.current;
    if (!cesiumReady || !Cesium || !MOON_ELLIPSOID || !viewer || viewer.isDestroyed() || !cameraCommand) {
      return;
    }

    const prefersReduced =
      typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = prefersReduced ? 0 : 0.75;
    const [west, south, east, north] = boundsLonLat;
    const centerLon = 0.5 * (west + east);
    const centerLat = 0.5 * (south + north);

    if (cameraCommand.kind === "fly_apollo17" || cameraCommand.kind === "reset") {
      viewer.camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(30.771665, 20.190777, 1600, MOON_ELLIPSOID),
        orientation: { heading: 0, pitch: Cesium.Math.toRadians(-82), roll: 0 },
        duration,
      });
    } else if (cameraCommand.kind === "global_context") {
      viewer.camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(30.771665, 18.0, 2_800_000, MOON_ELLIPSOID),
        orientation: { heading: 0, pitch: Cesium.Math.toRadians(-90), roll: 0 },
        duration,
      });
    } else if (cameraCommand.kind === "fit_analysis" || cameraCommand.kind === "top_down") {
      viewer.camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(centerLon, centerLat, 1150, MOON_ELLIPSOID),
        orientation: { heading: 0, pitch: Cesium.Math.toRadians(-90), roll: 0 },
        duration,
      });
    } else if (cameraCommand.kind === "zoom_in") {
      viewer.camera.zoomIn(400);
    } else if (cameraCommand.kind === "zoom_out") {
      viewer.camera.zoomOut(400);
    }
  }, [cesiumReady, cameraCommand, boundsLonLat]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#06090f]">
      <div
        ref={hostRef}
        data-testid="cesium-lunar-globe"
        className="cesium-container-host h-full w-full"
      />
      {cesiumLoadError && (
        <div className="absolute inset-x-4 top-16 rounded border border-[#ef626c]/60 bg-[#180d12]/92 px-3 py-2 font-mono-tech text-xs text-[#ffb4bc]">
          3D Lunar Globe Error: {cesiumLoadError}. Switch to 2D Regional Canvas above to continue scientific inspection.
        </div>
      )}
      {/* Explicit Discovery vs Exploration honesty HUD */}
      <div className="pointer-events-none absolute left-3 top-14 flex max-w-md flex-col gap-1.5">
        <div className="rounded border border-[var(--border-subtle)] bg-[#080b12]/88 px-2.5 py-1.5 font-mono-tech text-[10px] text-[#edf2f7]">
          <span className="text-[#42d9f5]">{globeMode.toUpperCase()} MODE</span> • IAU_2015:30100 Spherical
          Moon (R=1,737,400 m) • Flat Boulder Footprints (Height=null)
        </div>
        {globeMode === "exploration" && (
          <div className="rounded border border-[#e9c46a]/50 bg-[#101620]/90 px-2.5 py-1 text-[10px] text-[#f2d27f]">
            Global Moon WAC/LRO imagery token not configured offline; preserving neutral sphere + verified
            Apollo 17 regional overlays with zero AI re-execution.
          </div>
        )}
      </div>
    </div>
  );
}
