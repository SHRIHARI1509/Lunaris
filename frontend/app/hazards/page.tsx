"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Cpu,
  Maximize2,
  ShieldAlert,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { AppShell } from "@/components/shell/AppShell";
import { HazardControlsPanel } from "@/components/hazards/HazardControlsPanel";
import { AdvancedCapabilitiesCard } from "@/components/mission/AdvancedCapabilitiesCard";
import { CellInspectorPanel } from "@/components/scientific/CellInspectorPanel";
import { EvidenceDashboardPanel } from "@/components/scientific/EvidenceDashboardPanel";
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
} from "@/hooks/useLunarisQueries";
import { useWorkspaceStore } from "@/stores/workspaceStore";

type HazardTab = "mapping" | "evidence";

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
    setInspectorOpen,
    theme,
  } = useWorkspaceStore();

  const [tab, setTab] = useState<HazardTab>("mapping");
  const [advOpen, setAdvOpen] = useState<boolean>(false);
  const [localCameraCmd, setLocalCameraCmd] = useState<{ kind: string; seq: number } | null>(null);

  useEffect(() => {
    const t = searchParams.get("tab");
    if (t === "mapping" || t === "evidence") {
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
  const belowFivePxFloor = nominalPxExtent != null && nominalPxExtent < 5.0;

  return (
    <AppShell
      title="Hazard Intelligence"
      subtitle="Hazard Mapping & Model Evidence"
      inspectorTitle="Cell & Evidence Inspector"
      inspectorSubtitle={effectiveDatasetId}
      inspectorContent={
        <CellInspectorPanel inspection={pointInspect.data} isPending={pointInspect.isPending} />
      }
    >
      <div className="mx-auto max-w-[1480px] space-y-4">
        <div
          role="tablist"
          aria-label="Hazard Intelligence sections"
          className="inline-flex min-h-[38px] flex-wrap items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-well)] p-1"
        >
          {[
            { id: "mapping" as const, label: "Hazard Mapping", icon: ShieldAlert },
            { id: "evidence" as const, label: "Model Evidence", icon: Cpu },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setTabAndUrl(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-[4px] border px-3 py-1 text-xs font-medium transition-colors duration-150 ${
                  active
                    ? "border-[var(--accent-primary)]/50 bg-[var(--accent-primary)]/12 font-semibold text-[var(--text-primary)]"
                    : "border-transparent bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                }`}
              >
                {active && <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]" />}
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: HAZARD MAPPING */}
        {tab === "mapping" && (
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="lg:col-span-8 flex flex-col overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-3.5 py-2">
                <div>
                  <div className="font-display text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                    Classified Hazard Surface
                  </div>
                  <div className="font-mono-tech text-[11px] text-[var(--text-secondary)]">
                    {hazardSummary.data
                      ? `Version h${hazardSummary.data.hazard_version} · Click any cell to inspect`
                      : "Loading hazard summary…"}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="font-mono-tech hidden items-center gap-2.5 text-[11px] sm:flex">
                    <span className="text-[var(--hazard-low)]">● Low</span>
                    <span className="text-[var(--hazard-caution)]">▲ Caution</span>
                    <span className="text-[var(--hazard-high)]">◆ High</span>
                    <span className="text-[var(--hazard-unknown)]">? Unknown</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setLocalCameraCmd({ kind: "zoom_in", seq: Date.now() })}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-[3px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                      title="Zoom in"
                      aria-label="Zoom in"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setLocalCameraCmd({ kind: "zoom_out", seq: Date.now() })}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-[3px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                      title="Zoom out"
                      aria-label="Zoom out"
                    >
                      <ZoomOut className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setLocalCameraCmd({ kind: "fit_analysis", seq: Date.now() })}
                      className="inline-flex h-7 items-center gap-1 rounded-[3px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-[11px] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                      title="Fit to viewport"
                    >
                      <Maximize2 className="h-3 w-3" />
                      Fit
                    </button>
                  </div>
                </div>
              </div>

              <div className="relative h-[520px] w-full bg-[#05070b] lg:h-[680px]">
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
                  cameraCommand={localCameraCmd}
                  onSelectBoulder={selectBoulder}
                  onSelectCell={(c) => handleInspectCell("hazard_classification", c)}
                />
              </div>
            </div>

            <div className="lg:col-span-4 space-y-4">
              <HazardControlsPanel
                draft={hazardDraft}
                summary={hazardSummary.data}
                isPending={recalc.isPending}
                error={recalc.error instanceof Error ? recalc.error.message : null}
                onUpdateDraft={updateHazardDraft}
                onApply={(overrideCfg) => recalc.mutate(overrideCfg ?? hazardDraft)}
                onReset={() => resetHazardDraft()}
              />

              {/* Essential Scientific Uncertainty Warnings integrated directly in Hazard Mapping */}
              <div className="rounded-md border border-amber-500/35 bg-amber-500/8 p-3.5 space-y-2 text-xs">
                <div className="flex items-center gap-2 font-semibold text-[var(--status-amber-text)]">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>Scientific Uncertainty Notice</span>
                </div>
                {belowFivePxFloor ? (
                  <p className="leading-relaxed text-[var(--text-secondary)]">
                    Target obstacle (<span className="font-mono-tech">{reqDiamM.toFixed(1)} m</span>) spans{" "}
                    <span className="font-mono-tech text-[var(--status-amber-text)]">
                      {nominalPxExtent!.toFixed(1)} px
                    </span>{" "}
                    at {gsd?.toFixed(2)} m/px—below the provisional 5 px floor (
                    {provisionalFloorM?.toFixed(2)} m). Unseen small boulders cannot be ruled out, so{" "}
                    <span className="font-mono-tech">LOW_MAPPED_HAZARD</span> is withheld.
                  </p>
                ) : (
                  <p className="leading-relaxed text-[var(--text-secondary)]">
                    Unknown cells preserve unresolved detector validation (<span className="font-mono-tech">G1 NOT_PASSED</span>),
                    unavailable boulder heights (<span className="font-mono-tech">height_m = null</span>), and provisional
                    visibility limits.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: MODEL EVIDENCE */}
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

            <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <button
                type="button"
                onClick={() => setAdvOpen((v) => !v)}
                className="flex w-full items-center justify-between px-4 py-3 text-left"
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
