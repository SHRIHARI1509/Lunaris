"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Compass,
  Crosshair,
  Globe,
  Layers,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Moon,
  PanelBottomClose,
  PanelBottomOpen,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Play,
  RotateCcw,
  Settings,
  ShieldAlert,
  Sun,
  Target,
  Upload,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { DatasetUploadModal } from "@/components/datasets/DatasetUploadModal";
import { ConnectionAndGateBar } from "@/components/feedback/ConnectionAndGateBar";
import { HazardControlsPanel } from "@/components/hazards/HazardControlsPanel";
import { LayerManagerPanel } from "@/components/layers/LayerManagerPanel";
import { BoulderInspector } from "@/components/scientific/BoulderInspector";
import { CellInspectorPanel } from "@/components/scientific/CellInspectorPanel";
import { MissionCompatibilityPanel } from "@/components/scientific/MissionCompatibilityPanel";
import { ProvenanceAndEvidenceCard } from "@/components/scientific/ProvenanceAndEvidenceCard";
import { Button, ErrorBanner, HazardClassBadge } from "@/components/ui/Primitives";
import { CesiumDynamicHost } from "@/components/viewer/CesiumDynamicHost";
import Regional2DCanvas from "@/components/viewer/Regional2DCanvas";
import {
  useAnalysesQuery,
  useAnalysisDetailQuery,
  useAnalysisStatusQuery,
  useBoulderDetailQuery,
  useBoulderSpatialQuery,
  useDatasetMetadataQuery,
  useDatasetsQuery,
  useEvidenceSummaryQuery,
  useHazardRecalculateMutation,
  useHazardSummaryQuery,
  useHealthQuery,
  useLayersQuery,
  useMissionAssessMutation,
  useModelDetailQuery,
  useModelsQuery,
  usePointInspectMutation,
  useReadinessQuery,
  useStartAnalysisMutation,
} from "@/hooks/useLunarisQueries";
import { DEFAULT_BACKEND_URL, lunarisApi, LunarisApiError } from "@/lib/api/client";
import { formatLunarLonLat, shortHash } from "@/lib/utilities/format";
import { useWorkspaceStore, type SelectedCellTarget } from "@/stores/workspaceStore";

function WorkspaceInner() {
  const searchParams = useSearchParams();
  const {
    activeDatasetId,
    activeAnalysisId,
    selectedModelId,
    selectedInferenceProfile,
    selectedExecutionMode,
    globeMode,
    renderView,
    cameraCommand,
    cameraReadout,
    selectedBoulderId,
    hoveredBoulderId,
    enabledLayers,
    layerOpacities,
    activeInspectLayerId,
    boulderFilters,
    hazardDraft,
    missionDraft,
    theme,
    leftPanelCollapsed,
    rightPanelCollapsed,
    bottomPanelCollapsed,
    leftPanelWidth,
    rightPanelWidth,
    activeRightTab,
    setActiveDatasetId,
    setActiveAnalysisId,
    setModelAndProfile,
    setGlobeMode,
    setRenderView,
    dispatchCameraCommand,
    setCameraReadout,
    selectBoulder,
    setHoveredBoulder,
    selectCell,
    toggleLayer,
    setLayerOpacity,
    setActiveInspectLayerId,
    updateBoulderFilters,
    updateHazardDraft,
    resetHazardDraft,
    updateMissionDraft,
    toggleTheme,
    togglePanel,
    setActiveRightTab,
  } = useWorkspaceStore();

  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [authTokenInput, setAuthTokenInput] = useState("");
  const [reuseCachedDetections, setReuseCachedDetections] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [cursor2D, setCursor2D] = useState<{
    pxX: number;
    pxY: number;
    lonDeg: number | null;
    latDeg: number | null;
  } | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  const health = useHealthQuery();
  const readiness = useReadinessQuery();
  const models = useModelsQuery();
  const datasets = useDatasetsQuery();
  const analyses = useAnalysesQuery();

  // Auto-select latest completed analysis for active dataset when none is pinned yet
  useEffect(() => {
    if (!analyses.data || analyses.data.length === 0) return;
    const isDemoParam = searchParams.get("demo") === "apollo17";
    const stillExists = activeAnalysisId && analyses.data.some((a) => a.analysis_id === activeAnalysisId);
    if (!stillExists || isDemoParam) {
      const targetDs = isDemoParam ? "apollo17" : activeDatasetId;
      const completed =
        analyses.data.find(
          (a) =>
            a.dataset_id === targetDs &&
            (a.execution_state === "COMPLETED" || a.execution_state === "COMPLETED_WITH_LIMITATIONS")
        ) ?? analyses.data.find((a) => a.dataset_id === targetDs);
      if (completed && completed.analysis_id !== activeAnalysisId) {
        setActiveAnalysisId(completed.analysis_id);
      }
    }
  }, [analyses.data, activeAnalysisId, activeDatasetId, searchParams, setActiveAnalysisId]);

  const startAnalysisMut = useStartAnalysisMutation();
  const statusQuery = useAnalysisStatusQuery(activeAnalysisId, startAnalysisMut.isPending);
  const effectiveState = statusQuery.data?.execution_state;
  const isCompleted =
    effectiveState === "COMPLETED" || effectiveState === "COMPLETED_WITH_LIMITATIONS";

  const datasetMeta = useDatasetMetadataQuery(activeDatasetId);
  const modelDetail = useModelDetailQuery(selectedModelId);
  const analysisDetail = useAnalysisDetailQuery(activeAnalysisId);
  const layersQuery = useLayersQuery(activeAnalysisId, isCompleted);
  const hazardSummaryQuery = useHazardSummaryQuery(activeAnalysisId, isCompleted);
  const evidenceQuery = useEvidenceSummaryQuery(activeAnalysisId, isCompleted);
  const bouldersSpatialQuery = useBoulderSpatialQuery(activeAnalysisId, boulderFilters, isCompleted);
  const boulderDetailQuery = useBoulderDetailQuery(activeAnalysisId, selectedBoulderId);

  const hazardRecalcMut = useHazardRecalculateMutation(activeAnalysisId);
  const missionAssessMut = useMissionAssessMutation(activeAnalysisId);
  const pointInspectMut = usePointInspectMutation(activeAnalysisId);

  // Trigger a fresh analysis run automatically if Apollo 17 demo is opened with zero analyses in DB
  useEffect(() => {
    if (
      analyses.data &&
      analyses.data.length === 0 &&
      health.data?.status === "ok" &&
      !startAnalysisMut.isPending &&
      !startAnalysisMut.isSuccess
    ) {
      startAnalysisMut.mutate(
        {
          dataset_id: "apollo17",
          model_id: "lunaris-v3-exp-c-yolo26s-seg",
          inference_profile: "regional_scan",
          execution_mode: "research",
          reuse_cached_detections: true,
          is_demonstration: true,
        },
        {
          onSuccess: (accepted) => {
            setActiveAnalysisId(accepted.analysis_id);
          },
        }
      );
    }
  }, [analyses.data, health.data?.status, startAnalysisMut, setActiveAnalysisId]);

  // Tier B (non-georeferenced) imagery automatically enforces 2D Image-Local Canvas
  const isGeoreferenced = datasetMeta.data?.coordinate_system_mode !== "image_local";
  const effectiveRenderView = isGeoreferenced ? renderView : "regional2d";

  const layers = useMemo(() => layersQuery.data?.layers ?? [], [layersQuery.data]);
  const boulders = useMemo(
    () =>
      bouldersSpatialQuery.data?.features ??
      bouldersSpatialQuery.data?.feature_collection?.features ??
      [],
    [bouldersSpatialQuery.data]
  );

  const handleSelectCell = (cell: SelectedCellTarget) => {
    selectCell(cell);
    selectBoulder(null);
    pointInspectMut.mutate({
      layerId: cell.layerId || activeInspectLayerId,
      lon_deg: cell.lonDeg ?? undefined,
      lat_deg: cell.latDeg ?? undefined,
      px_x: cell.lonDeg === null ? cell.pxX : undefined,
      px_y: cell.latDeg === null ? cell.pxY : undefined,
    });
  };

  const handleStartNewAnalysis = () => {
    startAnalysisMut.mutate(
      {
        dataset_id: activeDatasetId,
        model_id: selectedModelId,
        inference_profile: selectedInferenceProfile,
        execution_mode: selectedExecutionMode,
        reuse_cached_detections: reuseCachedDetections,
        hazard_configuration: hazardDraft,
        mission_requirements: missionDraft,
        is_demonstration: activeDatasetId === "apollo17" && reuseCachedDetections,
      },
      {
        onSuccess: (accepted) => {
          setActiveAnalysisId(accepted.analysis_id);
        },
      }
    );
  };

  const toggleFullscreen = async () => {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

  const missionCompatResult =
    missionAssessMut.data?.mission_compatibility ??
    ((analysisDetail.data?.manifest?.mission_compatibility as Record<string, unknown> | undefined) ?? null);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* TOP COMMAND BAR */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2 hover:opacity-90">
            <div className="flex h-7 w-7 items-center justify-center rounded border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/10 text-[var(--accent-primary)]">
              <Moon className="h-4 w-4" />
            </div>
            <span className="font-display text-sm font-bold tracking-wide">LUNARIS V3.1</span>
          </Link>

          <div className="h-4 w-px bg-[var(--border-subtle)]" />

          {/* Discovery / Exploration Toggle */}
          <div className="flex rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setGlobeMode("discovery")}
              className={`rounded px-2 py-0.5 font-medium transition-colors ${
                globeMode === "discovery"
                  ? "bg-[var(--accent-primary)] text-[#051018]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Discovery
            </button>
            <button
              type="button"
              onClick={() => setGlobeMode("exploration")}
              className={`rounded px-2 py-0.5 font-medium transition-colors ${
                globeMode === "exploration"
                  ? "bg-[var(--accent-secondary)] text-white"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Exploration
            </button>
          </div>

          {/* 3D Globe / 2D Regional View Switcher */}
          <div className="flex rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5 text-[11px]">
            <button
              type="button"
              disabled={!isGeoreferenced}
              title={
                isGeoreferenced
                  ? "CesiumJS Spherical Moon 3D View"
                  : "3D Globe disabled for Tier B non-georeferenced imagery"
              }
              onClick={() => setRenderView("globe")}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium disabled:opacity-40 ${
                effectiveRenderView === "globe"
                  ? "bg-[var(--accent-primary)]/20 text-[var(--accent-primary)]"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              <Globe className="h-3 w-3" />
              <span>Lunar Globe</span>
            </button>
            <button
              type="button"
              onClick={() => setRenderView("regional2d")}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium ${
                effectiveRenderView === "regional2d"
                  ? "bg-[var(--accent-primary)]/20 text-[var(--accent-primary)]"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              <MapIcon className="h-3 w-3" />
              <span>2D Regional</span>
            </button>
          </div>

          <span className="hidden font-mono-tech text-[11px] text-[var(--text-secondary)] xl:inline">
            Dataset: <strong className="text-[var(--text-primary)]">{activeDatasetId}</strong> • Analysis:{" "}
            <strong className="text-[var(--text-primary)]">{activeAnalysisId ?? "none"}</strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <ConnectionAndGateBar
            health={health.data}
            readiness={readiness.data}
            isError={health.isError}
            onRefresh={() => {
              void health.refetch();
              void readiness.refetch();
            }}
          />

          <Button size="xs" variant="ghost" onClick={toggleTheme} aria-label="Toggle theme" title="Dark / Light theme">
            {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </Button>
          <Button
            size="xs"
            variant="ghost"
            onClick={() => setSettingsOpen((o) => !o)}
            aria-label="Backend settings"
            title="Connection & Token Settings"
          >
            <Settings className="h-3.5 w-3.5" />
          </Button>
          <Button size="xs" variant="ghost" onClick={() => void toggleFullscreen()} aria-label="Toggle fullscreen">
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </Button>
        </div>
      </header>

      {/* MAIN THREE-COLUMN MISSION CONTROL */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* LEFT WORKSPACE PANEL */}
        {!leftPanelCollapsed && (
          <aside
            style={{ width: `${leftPanelWidth}px` }}
            className="flex shrink-0 flex-col gap-3 overflow-y-auto border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
          >
            <div className="flex items-center justify-between">
              <span className="font-display text-xs font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
                Workspace &amp; Layers
              </span>
              <button
                type="button"
                aria-label="Collapse left panel"
                onClick={() => togglePanel("left")}
                className="rounded p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            </div>

            {/* Dataset & Analysis Execution Box */}
            <div className="space-y-2.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Region Dataset</span>
                <Button size="xs" variant="secondary" onClick={() => setUploadModalOpen(true)}>
                  <Upload className="h-3 w-3" />
                  Upload
                </Button>
              </div>
              <select
                aria-label="Select dataset"
                value={activeDatasetId}
                onChange={(e) => {
                  const nextDs = e.target.value;
                  setActiveDatasetId(nextDs);
                  const matching = analyses.data?.find(
                    (a) => a.dataset_id === nextDs && (a.execution_state === "COMPLETED" || a.execution_state === "COMPLETED_WITH_LIMITATIONS")
                  );
                  setActiveAnalysisId(matching?.analysis_id ?? null);
                }}
                className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs"
              >
                {(datasets.data ?? [{ dataset_id: "apollo17", name: "Apollo 17 Taurus-Littrow AOI" }]).map((d) => (
                  <option key={d.dataset_id} value={d.dataset_id}>
                    {d.name} ({d.dataset_id})
                  </option>
                ))}
              </select>

              <label className="flex flex-col gap-1 text-[11px]">
                <span className="text-[var(--text-secondary)]">Active Analysis Session</span>
                <select
                  aria-label="Select analysis session"
                  value={activeAnalysisId ?? ""}
                  onChange={(e) => setActiveAnalysisId(e.target.value || null)}
                  className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 font-mono-tech text-xs"
                >
                  <option value="">-- Run or Select Analysis --</option>
                  {(analyses.data ?? [])
                    .filter((a) => a.dataset_id === activeDatasetId)
                    .map((a) => (
                      <option key={a.analysis_id} value={a.analysis_id}>
                        {a.analysis_id} ({a.inference_profile}, h{a.hazard_version})
                      </option>
                    ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 text-[11px]">
                <span className="text-[var(--text-secondary)]">Detector Model</span>
                <select
                  aria-label="Select AI detector model"
                  value={selectedModelId}
                  onChange={(e) => setModelAndProfile(e.target.value, selectedInferenceProfile)}
                  className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 font-mono-tech text-xs"
                >
                  {(models.data ?? []).map((m) => (
                    <option key={m.model_id} value={m.model_id} disabled={!m.checkpoint_available}>
                      {m.model_id} {!m.checkpoint_available ? "(Pending GPU Weights)" : "(Provisional Fallback)"}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <label className="flex flex-col gap-1">
                  <span className="text-[var(--text-secondary)]">Profile</span>
                  <select
                    aria-label="Inference profile"
                    value={selectedInferenceProfile}
                    onChange={(e) =>
                      setModelAndProfile(
                        selectedModelId,
                        e.target.value as "quick_scan" | "regional_scan" | "precision_scan"
                      )
                    }
                    className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1 text-xs"
                  >
                    <option value="quick_scan">Quick Scan</option>
                    <option value="regional_scan">Regional Scan</option>
                    <option value="precision_scan">Precision Scan</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[var(--text-secondary)]">Mode</span>
                  <select
                    aria-label="Execution mode"
                    value={selectedExecutionMode}
                    onChange={(e) =>
                      setModelAndProfile(
                        selectedModelId,
                        selectedInferenceProfile,
                        e.target.value as "essential" | "scientific" | "research"
                      )
                    }
                    className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1 text-xs"
                  >
                    <option value="essential">Essential</option>
                    <option value="scientific">Scientific</option>
                    <option value="research">Research</option>
                  </select>
                </label>
              </div>

              <label className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={reuseCachedDetections}
                  onChange={(e) => setReuseCachedDetections(e.target.checked)}
                />
                <span>Reuse verified cached detections (fast)</span>
              </label>

              <Button
                variant="primary"
                size="sm"
                className="w-full"
                disabled={startAnalysisMut.isPending}
                onClick={handleStartNewAnalysis}
              >
                <Play className="h-3.5 w-3.5" />
                {startAnalysisMut.isPending ? "Submitting Job..." : "Run Analysis Session"}
              </Button>

              {startAnalysisMut.error && (
                <ErrorBanner
                  title="Analysis Submission Failed"
                  detail={
                    startAnalysisMut.error instanceof LunarisApiError
                      ? startAnalysisMut.error.detail
                      : startAnalysisMut.error.message
                  }
                />
              )}
            </div>

            {/* Dynamic Scientific Layer Registry */}
            {layers.length > 0 ? (
              <LayerManagerPanel
                layers={layers}
                enabledLayers={enabledLayers}
                layerOpacities={layerOpacities}
                activeInspectLayerId={activeInspectLayerId}
                boulderFilters={boulderFilters}
                onToggleLayer={toggleLayer}
                onSetOpacity={setLayerOpacity}
                onSetInspectLayer={setActiveInspectLayerId}
                onUpdateBoulderFilters={updateBoulderFilters}
              />
            ) : (
              <div className="rounded border border-[var(--border-subtle)] p-3 text-xs text-[var(--text-secondary)]">
                <Layers className="mb-1 h-4 w-4 text-[var(--accent-primary)]" />
                {statusQuery.data?.execution_state === "PENDING" || statusQuery.data?.execution_state === "RUNNING"
                  ? `Worker running phase: ${statusQuery.data.job_phase ?? "PROCESSING"} (${Math.round(
                      (statusQuery.data.progress_fraction ?? 0) * 100
                    )}%)`
                  : "Run or select a completed analysis to populate the 19-layer registry."}
              </div>
            )}
          </aside>
        )}

        {/* CENTRAL DOMINANT VIEWPORT */}
        <main className="relative min-w-0 flex-1 overflow-hidden bg-[#06090f]">
          {leftPanelCollapsed && (
            <button
              type="button"
              aria-label="Expand left panel"
              onClick={() => togglePanel("left")}
              className="absolute left-2 top-14 z-20 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 p-1.5 text-[var(--text-primary)]"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}
          {rightPanelCollapsed && (
            <button
              type="button"
              aria-label="Expand right panel"
              onClick={() => togglePanel("right")}
              className="absolute right-2 top-14 z-20 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 p-1.5 text-[var(--text-primary)]"
            >
              <PanelRightOpen className="h-4 w-4" />
            </button>
          )}

          {effectiveRenderView === "globe" ? (
            <CesiumDynamicHost
              analysisId={activeAnalysisId}
              layers={layers}
              enabledLayers={enabledLayers}
              layerOpacities={layerOpacities}
              boulders={boulders}
              selectedBoulderId={selectedBoulderId}
              hoveredBoulderId={hoveredBoulderId}
              showPolygons={boulderFilters.showPolygons}
              showCentroids={boulderFilters.showCentroids}
              globeMode={globeMode}
              cameraCommand={cameraCommand}
              activeInspectLayerId={activeInspectLayerId}
              onSelectBoulder={(bid) => selectBoulder(bid)}
              onSelectCell={handleSelectCell}
              onCameraChange={setCameraReadout}
            />
          ) : (
            <Regional2DCanvas
              analysisId={activeAnalysisId}
              layers={layers}
              enabledLayers={enabledLayers}
              layerOpacities={layerOpacities}
              boulders={boulders}
              selectedBoulderId={selectedBoulderId}
              hoveredBoulderId={hoveredBoulderId}
              showPolygons={boulderFilters.showPolygons}
              showCentroids={boulderFilters.showCentroids}
              activeInspectLayerId={activeInspectLayerId}
              cameraCommand={cameraCommand}
              onSelectBoulder={(bid) => selectBoulder(bid)}
              onSelectCell={handleSelectCell}
              onCursorReadout={setCursor2D}
            />
          )}

          {/* Backend Offline Overlay Notice */}
          {health.isError && (
            <div className="absolute left-1/2 top-14 z-20 w-full max-w-md -translate-x-1/2 px-3">
              <ErrorBanner
                title="Local Backend Unreachable"
                detail={`Start the backend via scripts/start_offline_demo.ps1 (expected at ${DEFAULT_BACKEND_URL}).`}
                onRetry={() => void health.refetch()}
              />
            </div>
          )}

          {/* Camera Controls Toolbar (top-right inside viewport) */}
          <div className="absolute right-3 top-3 z-10 flex flex-wrap items-center gap-1 rounded border border-[var(--border-subtle)] bg-[#080b12]/90 p-1 text-[11px] text-[#edf2f7]">
            {effectiveRenderView === "globe" && (
              <Button size="xs" variant="ghost" onClick={() => dispatchCameraCommand("global_context")}>
                <Globe className="h-3 w-3" />
                Global
              </Button>
            )}
            <Button size="xs" variant="ghost" onClick={() => dispatchCameraCommand("fly_apollo17")}>
              <Target className="h-3 w-3 text-[#42d9f5]" />
              Apollo 17
            </Button>
            <Button size="xs" variant="ghost" onClick={() => dispatchCameraCommand("fit_analysis")}>
              <Compass className="h-3 w-3" />
              Fit AOI
            </Button>
            <Button size="xs" variant="ghost" onClick={() => dispatchCameraCommand("zoom_in")} aria-label="Zoom in">
              <ZoomIn className="h-3 w-3" />
            </Button>
            <Button size="xs" variant="ghost" onClick={() => dispatchCameraCommand("zoom_out")} aria-label="Zoom out">
              <ZoomOut className="h-3 w-3" />
            </Button>
            <Button size="xs" variant="ghost" onClick={() => dispatchCameraCommand("reset")} aria-label="Reset camera">
              <RotateCcw className="h-3 w-3" />
            </Button>
          </div>

          {/* Coordinate & Mode HUD */}
          <div className="pointer-events-none absolute bottom-3 right-3 z-10 rounded border border-[var(--border-subtle)] bg-[#080b12]/90 px-2.5 py-1.5 font-mono-tech text-[10px] text-[#edf2f7]">
            {effectiveRenderView === "globe" ? (
              <span>
                Camera: {formatLunarLonLat(cameraReadout.lonDeg, cameraReadout.latDeg)} • Alt{" "}
                {cameraReadout.altitudeM ? `${Math.round(cameraReadout.altitudeM).toLocaleString()} m` : "?"}
              </span>
            ) : cursor2D ? (
              <span>
                Pixel ({Math.round(cursor2D.pxX)}, {Math.round(cursor2D.pxY)}) •{" "}
                {formatLunarLonLat(cursor2D.lonDeg, cursor2D.latDeg)}
              </span>
            ) : (
              <span>Move cursor over imagery to inspect coordinates</span>
            )}
          </div>
        </main>

        {/* RIGHT SCIENTIFIC INTELLIGENCE PANEL */}
        {!rightPanelCollapsed && (
          <aside
            style={{ width: `${rightPanelWidth}px` }}
            className="flex shrink-0 flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-2.5 py-2">
              <div className="flex gap-1 text-[11px]">
                {(
                  [
                    ["intelligence", "Inspect"],
                    ["hazards", "Hazards"],
                    ["mission", "Mission"],
                    ["provenance", "Provenance"],
                  ] as const
                ).map(([tabKey, label]) => (
                  <button
                    key={tabKey}
                    type="button"
                    onClick={() => setActiveRightTab(tabKey)}
                    className={`rounded px-2 py-1 font-medium transition-colors ${
                      activeRightTab === tabKey
                        ? "bg-[var(--accent-primary)]/18 text-[var(--accent-primary)]"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                aria-label="Collapse right panel"
                onClick={() => togglePanel("right")}
                className="rounded p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <PanelRightClose className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
              {activeRightTab === "intelligence" && (
                <>
                  <BoulderInspector detail={boulderDetailQuery.data} isLoading={boulderDetailQuery.isLoading} />
                  <CellInspectorPanel inspection={pointInspectMut.data} isPending={pointInspectMut.isPending} />

                  {/* Quick Boulder Catalogue Picker */}
                  {boulders.length > 0 && (
                    <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-2 text-xs">
                        <span className="font-display font-semibold uppercase tracking-wider">
                          Mapped Candidates ({boulders.length})
                        </span>
                        <span className="font-mono-tech text-[10px] text-[var(--text-secondary)]">Click to inspect</span>
                      </div>
                      <div className="max-h-52 divide-y divide-[var(--border-subtle)]/40 overflow-y-auto text-[11px]">
                        {boulders.slice(0, 60).map((f) => {
                          const p = f.properties;
                          const isSel = p.boulder_id === selectedBoulderId;
                          return (
                            <button
                              key={p.boulder_id}
                              type="button"
                              onMouseEnter={() => setHoveredBoulder(p.boulder_id)}
                              onMouseLeave={() => setHoveredBoulder(null)}
                              onClick={() => selectBoulder(p.boulder_id)}
                              className={`flex w-full items-center justify-between px-3 py-1.5 text-left transition-colors ${
                                isSel
                                  ? "bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]"
                                  : "hover:bg-[var(--bg-elevated)]"
                              }`}
                            >
                              <span className="font-mono-tech font-medium">{p.boulder_id}</span>
                              <span className="font-mono-tech text-[var(--text-secondary)]">
                                Feret {p.feret_max_m?.toFixed(2) ?? "?"} m • Conf{" "}
                                {p.confidence_raw !== null && p.confidence_raw !== undefined
                                  ? `${(p.confidence_raw * 100).toFixed(0)}%`
                                  : "Manual"}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}

              {activeRightTab === "hazards" && (
                <HazardControlsPanel
                  draft={hazardDraft}
                  summary={hazardSummaryQuery.data}
                  isPending={hazardRecalcMut.isPending}
                  error={
                    hazardRecalcMut.error instanceof LunarisApiError
                      ? hazardRecalcMut.error.detail
                      : hazardRecalcMut.error?.message
                  }
                  onUpdateDraft={updateHazardDraft}
                  onReset={resetHazardDraft}
                  onApply={(overrideCfg) => hazardRecalcMut.mutate(overrideCfg ?? hazardDraft)}
                />
              )}

              {activeRightTab === "mission" && (
                <MissionCompatibilityPanel
                  draft={missionDraft}
                  result={missionCompatResult}
                  gsdMPerPx={datasetMeta.data?.gsd_m_per_px ?? null}
                  isPending={missionAssessMut.isPending}
                  error={
                    missionAssessMut.error instanceof LunarisApiError
                      ? missionAssessMut.error.detail
                      : missionAssessMut.error?.message
                  }
                  onUpdateDraft={updateMissionDraft}
                  onAssess={(req) => missionAssessMut.mutate(req)}
                />
              )}

              {activeRightTab === "provenance" && (
                <ProvenanceAndEvidenceCard
                  analysis={analysisDetail.data}
                  dataset={datasetMeta.data}
                  model={modelDetail.data}
                  boulderCount={bouldersSpatialQuery.data?.total_matched ?? boulders.length}
                  evidenceSummary={evidenceQuery.data}
                />
              )}
            </div>
          </aside>
        )}
      </div>

      {/* BOTTOM CONTROL & SCIENTIFIC STATUS BAR */}
      <footer className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-[11px]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => togglePanel("bottom")}
              aria-label="Toggle bottom status drawer"
              className="inline-flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {bottomPanelCollapsed ? <PanelBottomOpen className="h-3.5 w-3.5" /> : <PanelBottomClose className="h-3.5 w-3.5" />}
              <span className="font-display font-semibold uppercase tracking-wider">Hazard Legend</span>
            </button>
            <HazardClassBadge hazardClass="LOW_MAPPED_HAZARD" />
            <HazardClassBadge hazardClass="CAUTION" />
            <HazardClassBadge hazardClass="HIGH_MAPPED_HAZARD" />
            <HazardClassBadge hazardClass="UNKNOWN" />
            <span className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono-tech text-[10px] text-[var(--text-secondary)]">
              <span className="nodata-pattern inline-block h-2.5 w-2.5 rounded-sm border border-[var(--border-strong)]" />
              NODATA
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 font-mono-tech text-[10px] text-[var(--text-secondary)]">
            <span>Model: {selectedModelId === "lunaris-v3-exp-c-yolo26s-seg" ? "EXP-C (Provisional)" : shortHash(selectedModelId, 16)}</span>
            <span>Native GSD: {datasetMeta.data?.gsd_m_per_px ? `${datasetMeta.data.gsd_m_per_px} m/px` : "N/A"}</span>
            <span>
              Inspect Target: <Crosshair className="inline h-3 w-3 text-[var(--accent-primary)]" /> {activeInspectLayerId}
            </span>
            {statusQuery.data && (
              <span>
                Revision: {statusQuery.data.active_revision_id} • h{statusQuery.data.hazard_version}
              </span>
            )}
          </div>
        </div>

        {!bottomPanelCollapsed && (
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)]/50 pt-1.5 text-[10px] text-[var(--text-secondary)]">
            <span className="flex items-center gap-1.5">
              <AlertTriangle className="h-3 w-3 text-[#f2d27f]" />
              Provisional scientific workstation outputs: Stage 02 G1 &amp; Stage 03 G2 gates NOT_PASSED; UNKNOWN denotes missing evidence or unsupported detectability, never safe terrain.
            </span>
            {!isGeoreferenced && (
              <span className="flex items-center gap-1 text-[#f2d27f]">
                <ShieldAlert className="h-3 w-3" />
                Image-Local Tier B Mode active (3D Lunar Globe &amp; lon/lat disabled)
              </span>
            )}
          </div>
        )}
      </footer>

      {/* Upload & Auth Modals */}
      <DatasetUploadModal
        open={uploadModalOpen}
        onClose={() => setUploadModalOpen(false)}
        onUploaded={(dsId) => {
          setActiveDatasetId(dsId);
          setActiveAnalysisId(null);
        }}
      />

      {settingsOpen && (
        <div
          role="dialog"
          aria-label="Backend Settings"
          className="fixed right-4 top-12 z-50 w-80 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
            <span className="font-display font-semibold">Connection &amp; Auth Settings</span>
            <button type="button" onClick={() => setSettingsOpen(false)} className="text-[var(--text-secondary)]">
              Close
            </button>
          </div>
          <div className="mt-2.5 space-y-2">
            <div className="font-mono-tech text-[10px] text-[var(--text-secondary)]">
              Backend URL: {DEFAULT_BACKEND_URL}
            </div>
            <label className="flex flex-col gap-1 text-[11px]">
              <span className="text-[var(--text-secondary)]">Bearer Token (optional for LOCAL_DEMO)</span>
              <input
                type="password"
                placeholder="Paste Supabase JWT or API token"
                value={authTokenInput}
                onChange={(e) => {
                  setAuthTokenInput(e.target.value);
                  lunarisApi.setAuthToken(e.target.value.trim() || null);
                }}
                className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 font-mono-tech text-xs"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
}

export default function WorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-[#080b12] font-mono-tech text-xs text-[#93a4b8]">
          Loading LUNARIS Mission Control Workspace...
        </div>
      }
    >
      <WorkspaceInner />
    </Suspense>
  );
}
