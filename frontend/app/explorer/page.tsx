"use client";

import React from "react";
import Link from "next/link";
import { Compass, Layers, ShieldAlert } from "lucide-react";
import { AppShell } from "@/components/shell/AppShell";
import { LayerManagerPanel } from "@/components/layers/LayerManagerPanel";
import { BoulderInspector } from "@/components/scientific/BoulderInspector";
import { Button, StatTile } from "@/components/ui/Primitives";
import { CesiumDynamicHost } from "@/components/viewer/CesiumDynamicHost";
import { useActiveSession } from "@/hooks/useActiveSession";
import {
  useBoulderDetailQuery,
  useBoulderSpatialQuery,
  useDatasetMetadataQuery,
  useLayersQuery,
} from "@/hooks/useLunarisQueries";
import { useWorkspaceStore } from "@/stores/workspaceStore";

export default function LunarExplorerPage() {
  const { effectiveAnalysisId, effectiveDatasetId } = useActiveSession();
  const {
    globeMode,
    setGlobeMode,
    renderView,
    setRenderView,
    selectedBoulderId,
    hoveredBoulderId,
    selectBoulder,
    enabledLayers,
    layerOpacities,
    activeInspectLayerId,
    toggleLayer,
    setLayerOpacity,
    setActiveInspectLayerId,
    boulderFilters,
    updateBoulderFilters,
    setInspectorOpen,
    cameraCommand,
    setCameraReadout,
    selectCell,
  } = useWorkspaceStore();

  const dataset = useDatasetMetadataQuery(effectiveDatasetId);
  const layers = useLayersQuery(effectiveAnalysisId);
  const spatial = useBoulderSpatialQuery(effectiveAnalysisId, boulderFilters);
  const boulderDetail = useBoulderDetailQuery(effectiveAnalysisId, selectedBoulderId);

  const [layerPopoverOpen, setLayerPopoverOpen] = React.useState(false);

  const inspectorNode =
    selectedBoulderId || boulderDetail.isLoading ? (
      <BoulderInspector detail={boulderDetail.data} isLoading={boulderDetail.isLoading} />
    ) : (
      <div className="space-y-4">
        <StatTile
          label="Active AOI"
          value={dataset.data?.name ?? effectiveDatasetId}
          hint="IAU_2015:30100 · Spherical Moon"
        />
        <StatTile
          label="Mapped Candidates"
          value={spatial.data?.features?.length ?? "—"}
          mono
          hint="Click any polygon on the globe or 2D/3D canvas to inspect."
        />
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs text-[var(--text-secondary)]">
          Full 2D Regional Canvas, 3D DEM Terrain mesh, and Polygon Editor workflows continue transitioning in UI-05.
          <Link href="/workspace" className="mt-2 block font-medium text-[var(--accent-primary)] hover:underline">
            Open Legacy 2D/3D Workspace →
          </Link>
        </div>
      </div>
    );

  return (
    <AppShell
      title="Lunar Explorer"
      subtitle="Interactive Globe & Spatial Discovery"
      noPadding
      inspectorTitle={boulderDetail.data?.record?.boulder_id ?? "Explorer Telemetry"}
      inspectorSubtitle={boulderDetail.data ? "Physical Boulder Measurements" : effectiveDatasetId}
      inspectorContent={inspectorNode}
      topBarActions={
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setLayerPopoverOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          >
            <Layers className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            Layers
          </button>
          <Link href="/hazards">
            <Button size="xs" variant="ghost">
              <ShieldAlert className="h-3.5 w-3.5" />
              Hazards
            </Button>
          </Link>
          <Link href="/mission">
            <Button size="xs" variant="ghost">
              <Compass className="h-3.5 w-3.5" />
              Mission
            </Button>
          </Link>
        </div>
      }
    >
      <div className="relative h-full w-full overflow-hidden bg-[#05070b]">
        <CesiumDynamicHost
          analysisId={effectiveAnalysisId}
          layers={layers.data?.layers ?? []}
          globeMode={globeMode}
          enabledLayers={enabledLayers}
          layerOpacities={layerOpacities}
          boulders={spatial.data?.features ?? []}
          selectedBoulderId={selectedBoulderId}
          hoveredBoulderId={hoveredBoulderId}
          showPolygons={boulderFilters.showPolygons}
          showCentroids={boulderFilters.showCentroids}
          cameraCommand={cameraCommand}
          activeInspectLayerId={activeInspectLayerId}
          onSelectBoulder={(id) => {
            selectBoulder(id);
            if (id) setInspectorOpen(true);
          }}
          onSelectCell={(cell) => {
            selectCell(cell);
            setInspectorOpen(true);
          }}
          onCameraChange={setCameraReadout}
        />

        {/* Eclipse-inspired floating mode pill */}
        <div className="glass-hud absolute top-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-xl p-1">
          <button
            type="button"
            onClick={() => setGlobeMode("discovery")}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              globeMode === "discovery"
                ? "bg-[var(--accent-primary)] text-[#080a0f]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            Discovery Moon
          </button>
          <button
            type="button"
            onClick={() => setGlobeMode("exploration")}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              globeMode === "exploration"
                ? "bg-[var(--accent-primary)] text-[#080a0f]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            Exploration Globe
          </button>
          <Link
            href="/workspace"
            onClick={() => setRenderView("regional2d")}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              renderView === "regional2d"
                ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            2D / 3D Workspace →
          </Link>
        </div>

        {/* Floating Layer Manager Popover */}
        {layerPopoverOpen && (
          <div className="glass-hud absolute top-16 left-4 z-20 max-h-[72vh] w-80 overflow-y-auto rounded-xl p-2 shadow-2xl">
            <LayerManagerPanel
              layers={layers.data?.layers ?? []}
              enabledLayers={enabledLayers}
              layerOpacities={layerOpacities}
              activeInspectLayerId={activeInspectLayerId}
              boulderFilters={boulderFilters}
              onToggleLayer={(id) => toggleLayer(id)}
              onSetOpacity={setLayerOpacity}
              onSetInspectLayer={setActiveInspectLayerId}
              onUpdateBoulderFilters={updateBoulderFilters}
            />
          </div>
        )}
      </div>
    </AppShell>
  );
}
