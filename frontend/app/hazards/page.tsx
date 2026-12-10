"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, ChevronUp, Cpu, HelpCircle, Layers, Mountain, ShieldAlert } from "lucide-react";
import { AppShell } from "@/components/shell/AppShell";
import { HazardControlsPanel } from "@/components/hazards/HazardControlsPanel";
import { AdvancedCapabilitiesCard } from "@/components/mission/AdvancedCapabilitiesCard";
import { CellInspectorPanel } from "@/components/scientific/CellInspectorPanel";
import { EvidenceDashboardPanel } from "@/components/scientific/EvidenceDashboardPanel";
import { StatTile } from "@/components/ui/Primitives";
import Regional2DCanvas from "@/components/viewer/Regional2DCanvas";
import { useActiveSession } from "@/hooks/useActiveSession";
import {
  useAnalysisDetailQuery,
  useAnalysisStatusQuery,
  useBoulderSpatialQuery,
  useComparisonResultsQuery,
  useDatasetMetadataQuery,
  useEvidenceSummaryQuery,
  useHazardRecalculateMutation,
  useHazardSummaryQuery,
  useHeightClearanceMutation,
  useLayersQuery,
  useMissionCapabilitiesQuery,
  useMissionReportMutation,
  useModelDetailQuery,
  useModelsQuery,
  usePointInspectMutation,
  useSimulationResultsQuery,
  useTerrainMetadataQuery,
} from "@/hooks/useLunarisQueries";
import { useWorkspaceStore } from "@/stores/workspaceStore";

type HazardTab = "mapping" | "terrain" | "uncertainty" | "evidence";

const TERRAIN_OVERLAY_OPTIONS = [
  { id: "terrain_slope", label: "Terrain Slope Gradient (Native DEM)" },
  { id: "dem_elevation", label: "DEM Elevation (Native)" },
  { id: "boulder_density", label: "Boulder Density (10×10 m)" },
  { id: "rock_abundance", label: "Rock Abundance Fraction" },
  { id: "obstacle_clearance", label: "Horizontal Obstacle Clearance" },
];

function HazardIntelligenceInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { effectiveAnalysisId, effectiveDatasetId } = useActiveSession();
  const {
    boulderFilters,
    hazardDraft,
    updateHazardDraft,
    resetHazardDraft,
    missionDraft,
    selectedModelId,
    selectedBoulderId,
    hoveredBoulderId,
    selectBoulder,
    selectCell,
    layerOpacities,
    cameraCommand,
    setInspectorOpen,
    theme,
  } = useWorkspaceStore();

  const [tab, setTab] = useState<HazardTab>("mapping");
  const [terrainLayerId, setTerrainLayerId] = useState<string>("terrain_slope");
  const [advOpen, setAdvOpen] = useState<boolean>(false);

  useEffect(() => {
    const t = searchParams.get("tab");
    if (t === "mapping" || t === "terrain" || t === "uncertainty" || t === "evidence") {
      setTab(t);
    }
  }, [searchParams]);

  const setTabAndUrl = (next: HazardTab) => {
    setTab(next);
    router.replace(`/hazards?tab=${next}`, { scroll: false });
  };

  const detail = useAnalysisDetailQuery(effectiveAnalysisId);
  const statusQuery = useAnalysisStatusQuery(effectiveAnalysisId);
  const isCompleted =
    statusQuery.data?.execution_state === "COMPLETED" ||
    statusQuery.data?.execution_state === "COMPLETED_WITH_LIMITATIONS";
  const dataset = useDatasetMetadataQuery(effectiveDatasetId);
  const layers = useLayersQuery(effectiveAnalysisId, isCompleted);
  const models = useModelsQuery();
  const modelDetail = useModelDetailQuery(selectedModelId);
  const spatial = useBoulderSpatialQuery(effectiveAnalysisId, boulderFilters, isCompleted);
  const hazardSummary = useHazardSummaryQuery(effectiveAnalysisId, isCompleted);
  const evidenceSummary = useEvidenceSummaryQuery(effectiveAnalysisId, isCompleted);
  const terrainMeta = useTerrainMetadataQuery(effectiveAnalysisId, isCompleted);
  const capabilities = useMissionCapabilitiesQuery(effectiveAnalysisId, isCompleted);
  const simResults = useSimulationResultsQuery(effectiveAnalysisId, isCompleted);
  const compResults = useComparisonResultsQuery(effectiveAnalysisId, isCompleted);

  const recalc = useHazardRecalculateMutation(effectiveAnalysisId);
  const pointInspect = usePointInspectMutation(effectiveAnalysisId);
  const heightCheck = useHeightClearanceMutation(effectiveAnalysisId);
  const missionReport = useMissionReportMutation(effectiveAnalysisId);

  const handleInspectCell = (
    layerId: string,
    cell: { row: number; col: number; lonDeg: number | null; latDeg: number | null; pxX: number; pxY: number }
  ) => {
    selectCell({ ...cell, layerId });
    setInspectorOpen(true);
    pointInspect.mutate({
      layerId,
      row: cell.row,
      col: cell.col,
      lon_deg: cell.lonDeg ?? undefined,
      lat_deg: cell.latDeg ?? undefined,
      px_x: cell.pxX,
      px_y: cell.pxY,
    });
  };

  const gsd = dataset.data?.gsd_m_per_px ?? null;
  const reqDiamM = missionDraft.min_hazardous_diameter_m ?? 2.0;
  const nominalPxExtent = gsd && gsd > 0 ? reqDiamM / gsd : null;
  const provisionalFloorM = gsd && gsd > 0 ? gsd * 5.0 : null;

  const unknownStats = (evidenceSummary.data?.unknown_reasons ?? {}) as Record<string, number>;
  const unknownEntries = Object.entries(unknownStats);

  return (
    <AppShell
      title="Hazard Intelligence"
      subtitle="Mapping, Terrain, Uncertainty & Evidence"
      inspectorTitle="Cell & Evidence Inspector"
      inspectorSubtitle={effectiveDatasetId}
      inspectorContent={
        <CellInspectorPanel inspection={pointInspect.data} isPending={pointInspect.isPending} />
      }
    >
      <div className="mx-auto max-w-6xl space-y-6">
        <div
          role="tablist"
          aria-label="Hazard Intelligence sections"
          className="inline-flex flex-wrap gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1"
        >
          {[
            { id: "mapping" as const, label: "Hazard Mapping", icon: ShieldAlert },
            { id: "terrain" as const, label: "Terrain Intelligence", icon: Mountain },
            { id: "uncertainty" as const, label: "Uncertainty", icon: HelpCircle },
            { id: "evidence" as const, label: "Model Evidence", icon: Cpu },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                role="tab"
                aria-selected={tab === item.id}
                type="button"
                onClick={() => setTabAndUrl(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  tab === item.id
                    ? "bg-[var(--accent-primary)]/14 text-[var(--accent-primary)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
        {/* TAB 1: HAZARD MAPPING */}
        {tab === "mapping" && (
          <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
            <div className="flex flex-col overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2.5">
                <div>
                  <div className="font-display text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                    Classified Hazard Surface
                  </div>
                  <div className="font-mono-tech text-[11px] text-[var(--text-secondary)]">
                    {hazardSummary.data ? `Version h${hazardSummary.data.hazard_version} · 10×10 m moving window` : "Loading summary..."}
                  </div>
                </div>
                <div className="font-mono-tech hidden items-center gap-2 text-[10px] sm:flex">
                  <span className="text-[var(--hazard-low)]">● Low</span>
                  <span className="text-[var(--hazard-caution)]">▲ Caution</span>
                  <span className="text-[var(--hazard-high)]">◆ High</span>
                  <span className="text-[var(--hazard-unknown)]">? Unknown</span>
                </div>
              </div>
              <div className="relative h-[520px] w-full bg-[#05070b]">
                <Regional2DCanvas
                  analysisId={effectiveAnalysisId}
                  layers={layers.data?.layers ?? []}
                  enabledLayers={{
                    orthomosaic: true,
                    hazard_classification: true,
                    boulder_polygons: true,
                  }}
                  layerOpacities={{ ...layerOpacities, hazard_classification: 0.65 }}
                  boulders={spatial.data?.features ?? []}
                  selectedBoulderId={selectedBoulderId}
                  hoveredBoulderId={hoveredBoulderId}
                  showPolygons
                  showCentroids={false}
                  activeInspectLayerId="hazard_classification"
                  cameraCommand={cameraCommand}
                  onSelectBoulder={selectBoulder}
                  onSelectCell={(c) => handleInspectCell("hazard_classification", c)}
                />
              </div>
            </div>

            <HazardControlsPanel
              draft={hazardDraft}
              summary={hazardSummary.data}
              isPending={recalc.isPending}
              error={recalc.error instanceof Error ? recalc.error.message : null}
              onUpdateDraft={updateHazardDraft}
              onApply={(overrideCfg) => recalc.mutate(overrideCfg ?? hazardDraft)}
              onReset={() => resetHazardDraft()}
            />
          </div>
        )}

        {/* TAB 2: TERRAIN INTELLIGENCE */}
        {tab === "terrain" && (
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatTile
                label="Native DEM GSD"
                value={terrainMeta.data?.native_dem_resolution_m != null ? `${terrainMeta.data.native_dem_resolution_m} m/px` : "Unavailable"}
                mono
              />
              <StatTile
                label="Elevation Span"
                value={
                  terrainMeta.data?.elevation_bounds_m?.[0] != null && terrainMeta.data?.elevation_bounds_m?.[1] != null
                    ? `${terrainMeta.data.elevation_bounds_m[0].toFixed(1)} .. ${terrainMeta.data.elevation_bounds_m[1].toFixed(1)} m`
                    : "Unavailable"
                }
                mono
              />
              <StatTile
                label="Max Derived Slope"
                value={terrainMeta.data?.max_slope_deg != null ? `${terrainMeta.data.max_slope_deg.toFixed(1)}°` : "Unavailable"}
                mono
                tone="amber"
              />
              <StatTile
                label="Terrain Coverage"
                value={terrainMeta.data?.available ? "Available (2 m Native)" : "Unavailable"}
              />
            </div>

            <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr]">
              <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2.5">
                  <span className="font-display text-xs font-semibold uppercase tracking-wider">
                    Terrain &amp; Rock Abundance Layer
                  </span>
                  <select
                    value={terrainLayerId}
                    onChange={(e) => setTerrainLayerId(e.target.value)}
                    aria-label="Terrain overlay layer"
                    className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs"
                  >
                    {TERRAIN_OVERLAY_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="relative h-[480px] w-full bg-[#05070b]">
                  <Regional2DCanvas
                    analysisId={effectiveAnalysisId}
                    layers={layers.data?.layers ?? []}
                    enabledLayers={{ orthomosaic: true, [terrainLayerId]: true }}
                    layerOpacities={{ ...layerOpacities, [terrainLayerId]: 0.72 }}
                    boulders={spatial.data?.features ?? []}
                    selectedBoulderId={selectedBoulderId}
                    hoveredBoulderId={hoveredBoulderId}
                    showPolygons={false}
                    showCentroids={false}
                    activeInspectLayerId={terrainLayerId}
                    cameraCommand={cameraCommand}
                    onSelectBoulder={selectBoulder}
                    onSelectCell={(c) => handleInspectCell(terrainLayerId, c)}
                  />
                </div>
              </div>

              <div className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-xs leading-relaxed text-[var(--text-secondary)]">
                <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Scale &amp; Elevation Honesty
                </h3>
                <p>
                  Native LROC DTM spacing is <strong>2.0 m/px</strong> while the orthomosaic is <strong>0.6 m/px</strong>. Coarse elevation cells never establish sub-2 m boulder heights or micro-roughness, and NoData terrain pixels remain explicitly flagged rather than interpolated to zero slope.
                </p>
                <p>
                  Click any terrain pixel in the map to inspect the exact backend raster value, lunar planetocentric coordinates (<span className="font-mono-tech">IAU_2015:30100</span>), and unknown-reason flags.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: UNCERTAINTY INTELLIGENCE */}
        {tab === "uncertainty" && (
          <div className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Resolution Compatibility Explainer */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-[var(--accent-primary)]" />
                  <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                    Resolution-Aware Detectability Explainer
                  </h3>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Compares your requested mission obstacle size against native image scale and the provisional <strong>5-pixel screening band</strong> (development baseline only, not a certified detection guarantee).
                </p>

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
                    <div className="text-[10px] uppercase text-[var(--text-muted)]">Source GSD</div>
                    <div className="font-mono-tech mt-1 text-base font-semibold">
                      {gsd ? `${gsd.toFixed(2)} m/px` : "Unavailable"}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
                    <div className="text-[10px] uppercase text-[var(--text-muted)]">Target Obstacle</div>
                    <div className="font-mono-tech mt-1 text-base font-semibold">
                      {reqDiamM.toFixed(2)} m
                    </div>
                  </div>
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
                    <div className="text-[10px] uppercase text-[var(--text-muted)]">Nominal Pixel Extent</div>
                    <div className="font-mono-tech mt-1 text-base font-semibold text-[var(--accent-primary)]">
                      {nominalPxExtent ? `${nominalPxExtent.toFixed(2)} px` : "Unavailable"}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
                    <div className="text-[10px] uppercase text-[var(--text-muted)]">Provisional 5 px Floor</div>
                    <div className="font-mono-tech mt-1 text-base font-semibold text-[var(--status-amber-text)]">
                      {provisionalFloorM ? `${provisionalFloorM.toFixed(2)} m` : "Unavailable"}
                    </div>
                  </div>
                </div>

                {nominalPxExtent != null && nominalPxExtent < 5.0 && (
                  <div className="mt-4 rounded-lg border border-[var(--hazard-caution)]/45 bg-[var(--hazard-caution)]/10 p-3 text-xs text-[var(--status-amber-text)]">
                    <strong>Scientific Abstention Active:</strong> {reqDiamM.toFixed(2)} m spans only{" "}
                    <span className="font-mono-tech">{nominalPxExtent.toFixed(2)} px</span> at {gsd} m/px—below the provisional 5 px floor ({provisionalFloorM?.toFixed(2)} m). Unseen small boulders cannot be ruled out, so <span className="font-mono-tech">LOW_MAPPED_HAZARD</span> is withheld.
                  </div>
                )}
              </div>

              {/* Unknown-Reason Breakdown */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
                <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Unknown-Terrain &amp; Visibility Reason Breakdown
                </h3>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Dark or low-contrast regions are flagged as provisional visibility proxies—never assumed to be physical shadows without single-acquisition solar geometry.
                </p>
                {unknownEntries.length > 0 ? (
                  <div className="mt-4 space-y-2.5">
                    {unknownEntries.map(([reason, count]) => (
                      <div key={reason} className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs">
                        <span className="font-mono-tech text-[var(--text-primary)]">{reason}</span>
                        <span className="font-mono-tech text-[var(--text-secondary)]">{count}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-4 text-xs text-[var(--text-secondary)]">
                    Unknown pixels preserve unresolved detector validation (<span className="font-mono-tech">G1 NOT_PASSED</span>), missing boulder heights (<span className="font-mono-tech">height_m = null</span>), and provisional visibility limits.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: MODEL EVIDENCE */}
        {tab === "evidence" && (
          <div className="space-y-6">
            <EvidenceDashboardPanel
              analysis={detail.data}
              dataset={dataset.data}
              modelDetail={modelDetail.data}
              modelsList={models.data ?? []}
              boulders={spatial.data?.features ?? []}
              evidenceSummary={evidenceSummary.data}
              theme={theme}
            />

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <button
                type="button"
                onClick={() => setAdvOpen((v) => !v)}
                className="flex w-full items-center justify-between px-5 py-3.5 text-left"
              >
                <div>
                  <div className="font-display text-sm font-semibold text-[var(--text-primary)]">
                    Advanced Conditional Capabilities (Stage 03E/03F/06F)
                  </div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    Shadow photometry, height-aware clearance, multi-illumination fusion, stereo ASP/ISIS, and residual modelling
                  </div>
                </div>
                {advOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
              {advOpen && (
                <div className="border-t border-[var(--border-subtle)] p-4">
                  <AdvancedCapabilitiesCard
                    analysisId={effectiveAnalysisId}
                    capabilitiesData={capabilities.data}
                    heightCheckResult={heightCheck.data}
                    isCheckingHeight={heightCheck.isPending}
                    heightError={heightCheck.error instanceof Error ? heightCheck.error.message : null}
                    onCheckHeightClearance={(underbodyM, useSyntheticFixture) =>
                      heightCheck.mutate({ underbody_clearance_m: underbodyM, use_synthetic_fixture: useSyntheticFixture })
                    }
                    missionReport={missionReport.data}
                    isFetchingReport={missionReport.isPending}
                    onFetchMissionReport={() => missionReport.mutate()}
                    comparisonResult={compResults.data?.latest ?? null}
                    simulationResult={simResults.data?.latest ?? null}
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function HazardIntelligencePage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-[var(--text-secondary)]">Loading Hazard Intelligence...</div>}>
      <HazardIntelligenceInner />
    </Suspense>
  );
}
