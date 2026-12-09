import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { HazardConfigurationInput, MissionRequirementsInput } from "@/types/lunaris";

export type GlobeMode = "discovery" | "exploration";
export type ViewportRenderMode = "globe" | "regional2d";
export type AppTheme = "dark" | "light";
export type CameraCommandKind =
  | "fly_apollo17"
  | "global_context"
  | "fit_analysis"
  | "top_down"
  | "reset"
  | "zoom_in"
  | "zoom_out";

export interface SelectedCellTarget {
  row: number;
  col: number;
  lonDeg: number | null;
  latDeg: number | null;
  pxX: number;
  pxY: number;
  layerId: string;
}

export interface CameraReadoutState {
  lonDeg: number | null;
  latDeg: number | null;
  altitudeM: number | null;
}

export interface BoulderDisplayFilters {
  minConfidence: number | null;
  minDiameterM: number | null;
  geometryMode: "simplified" | "full" | "centroid";
  showPolygons: boolean;
  showCentroids: boolean;
}

export const DEFAULT_HAZARD_CONFIG: HazardConfigurationInput = {
  config_version: "v3.1-default",
  mode: "terrain_inclusive",
  cell_size_m: 1.0,
  window_width_m: 10.0,
  window_height_m: 10.0,
  min_valid_coverage_fraction: 0.8,
  diameter_metric: "feret_max_m",
  diameter_low_upper_m: 2.0,
  diameter_high_above_m: 4.0,
  density_low_upper_per_100m2: 2.0,
  density_high_above_per_100m2: 5.0,
  slope_low_upper_deg: 5.0,
  slope_high_above_deg: 10.0,
  obstacle_buffer_m: 0.0,
  min_confidence: null,
  require_g1_validated_detector: true,
  async_if_rebuild_required: true,
};

export const DEFAULT_MISSION_REQUIREMENTS: MissionRequirementsInput = {
  mission_id: "apollo17_general_screening",
  display_name: "General Lunar Screening (Illustrative)",
  min_hazardous_diameter_m: 2.0,
  max_acceptable_slope_deg: 10.0,
  min_observation_coverage_fraction: 0.8,
  require_clear_visibility: true,
  min_required_recall: 0.85,
  require_terrain_products: true,
  require_obstacle_height: false,
  require_g1_validated_detector: true,
  is_illustrative_profile: true,
};

export interface WorkspaceState {
  // Active resource selections (authoritative payloads live in TanStack Query!)
  activeDatasetId: string;
  activeAnalysisId: string | null;
  selectedModelId: string;
  selectedInferenceProfile: "quick_scan" | "regional_scan" | "precision_scan";
  selectedExecutionMode: "essential" | "scientific" | "research";

  // Viewer & camera state
  globeMode: GlobeMode;
  renderView: ViewportRenderMode;
  verticalExaggeration: number;
  cameraCommand: { kind: CameraCommandKind; seq: number } | null;
  cameraReadout: CameraReadoutState;

  // Selections
  selectedBoulderId: string | null;
  hoveredBoulderId: string | null;
  selectedCell: SelectedCellTarget | null;

  // Layer display controls
  enabledLayers: Record<string, boolean>;
  layerOpacities: Record<string, number>;
  activeInspectLayerId: string;

  // Filters & drafts
  boulderFilters: BoulderDisplayFilters;
  hazardDraft: HazardConfigurationInput;
  missionDraft: MissionRequirementsInput;

  // Panel layout & theme
  theme: AppTheme;
  leftPanelCollapsed: boolean;
  rightPanelCollapsed: boolean;
  bottomPanelCollapsed: boolean;
  leftPanelWidth: number;
  rightPanelWidth: number;
  activeRightTab: "intelligence" | "hazards" | "mission" | "provenance";

  // Actions
  setActiveDatasetId: (datasetId: string) => void;
  setActiveAnalysisId: (analysisId: string | null) => void;
  setModelAndProfile: (
    modelId: string,
    profile: "quick_scan" | "regional_scan" | "precision_scan",
    mode?: "essential" | "scientific" | "research"
  ) => void;
  setGlobeMode: (mode: GlobeMode) => void;
  setRenderView: (view: ViewportRenderMode) => void;
  setVerticalExaggeration: (exag: number) => void;
  dispatchCameraCommand: (kind: CameraCommandKind) => void;
  setCameraReadout: (readout: CameraReadoutState) => void;
  selectBoulder: (boulderId: string | null) => void;
  setHoveredBoulder: (boulderId: string | null) => void;
  selectCell: (cell: SelectedCellTarget | null) => void;
  toggleLayer: (layerId: string, enabled?: boolean) => void;
  setLayerOpacity: (layerId: string, opacity: number) => void;
  setActiveInspectLayerId: (layerId: string) => void;
  updateBoulderFilters: (patch: Partial<BoulderDisplayFilters>) => void;
  updateHazardDraft: (patch: Partial<HazardConfigurationInput>) => void;
  resetHazardDraft: () => void;
  updateMissionDraft: (patch: Partial<MissionRequirementsInput>) => void;
  setTheme: (theme: AppTheme) => void;
  toggleTheme: () => void;
  togglePanel: (panel: "left" | "right" | "bottom") => void;
  setPanelWidth: (panel: "left" | "right", width: number) => void;
  setActiveRightTab: (tab: "intelligence" | "hazards" | "mission" | "provenance") => void;
}

export const useWorkspaceStore = create<WorkspaceState>()(
  persist(
    (set) => ({
      activeDatasetId: "apollo17",
      activeAnalysisId: null,
      selectedModelId: "lunaris-v3-exp-c-yolo26s-seg",
      selectedInferenceProfile: "regional_scan",
      selectedExecutionMode: "scientific",

      globeMode: "discovery",
      renderView: "globe",
      verticalExaggeration: 1.0,
      cameraCommand: null,
      cameraReadout: { lonDeg: 30.77, latDeg: 20.19, altitudeM: 4500 },

      selectedBoulderId: null,
      hoveredBoulderId: null,
      selectedCell: null,

      enabledLayers: {
        orthomosaic: true,
        hazard_classification: true,
        boulder_polygons: true,
        boulder_centroids: false,
        terrain_slope: false,
        visibility_proxy: false,
      },
      layerOpacities: {
        orthomosaic: 1.0,
        hazard_classification: 0.62,
        boulder_density: 0.72,
        rock_abundance: 0.72,
        obstacle_clearance: 0.72,
        terrain_slope: 0.65,
        dem_elevation: 0.65,
        visibility_proxy: 0.65,
        observation_coverage: 0.55,
        detectability_status: 0.65,
        mission_compatibility: 0.65,
        unknown_reason_mask: 0.65,
      },
      activeInspectLayerId: "hazard_classification",

      boulderFilters: {
        minConfidence: null,
        minDiameterM: null,
        geometryMode: "simplified",
        showPolygons: true,
        showCentroids: false,
      },
      hazardDraft: { ...DEFAULT_HAZARD_CONFIG },
      missionDraft: { ...DEFAULT_MISSION_REQUIREMENTS },

      theme: "dark",
      leftPanelCollapsed: false,
      rightPanelCollapsed: false,
      bottomPanelCollapsed: false,
      leftPanelWidth: 316,
      rightPanelWidth: 372,
      activeRightTab: "intelligence",

      setActiveDatasetId: (datasetId) =>
        set({
          activeDatasetId: datasetId,
          selectedBoulderId: null,
          selectedCell: null,
        }),
      setActiveAnalysisId: (analysisId) =>
        set({
          activeAnalysisId: analysisId,
          selectedBoulderId: null,
          selectedCell: null,
        }),
      setModelAndProfile: (modelId, profile, mode) =>
        set((s) => ({
          selectedModelId: modelId,
          selectedInferenceProfile: profile,
          selectedExecutionMode: mode ?? s.selectedExecutionMode,
        })),
      setGlobeMode: (globeMode) => set({ globeMode }),
      setRenderView: (renderView) => set({ renderView }),
      setVerticalExaggeration: (verticalExaggeration) =>
        set({ verticalExaggeration: Math.max(0.5, Math.min(5.0, verticalExaggeration)) }),
      dispatchCameraCommand: (kind) =>
        set((s) => ({ cameraCommand: { kind, seq: (s.cameraCommand?.seq ?? 0) + 1 } })),
      setCameraReadout: (cameraReadout) => set({ cameraReadout }),
      selectBoulder: (selectedBoulderId) =>
        set((s) => ({
          selectedBoulderId,
          activeRightTab: selectedBoulderId ? "intelligence" : s.activeRightTab,
        })),
      setHoveredBoulder: (hoveredBoulderId) => set({ hoveredBoulderId }),
      selectCell: (selectedCell) =>
        set((s) => ({
          selectedCell,
          activeRightTab: selectedCell ? "intelligence" : s.activeRightTab,
        })),
      toggleLayer: (layerId, enabled) =>
        set((s) => ({
          enabledLayers: {
            ...s.enabledLayers,
            [layerId]: enabled !== undefined ? enabled : !s.enabledLayers[layerId],
          },
        })),
      setLayerOpacity: (layerId, opacity) =>
        set((s) => ({
          layerOpacities: {
            ...s.layerOpacities,
            [layerId]: Math.max(0, Math.min(1, opacity)),
          },
        })),
      setActiveInspectLayerId: (activeInspectLayerId) => set({ activeInspectLayerId }),
      updateBoulderFilters: (patch) =>
        set((s) => ({ boulderFilters: { ...s.boulderFilters, ...patch } })),
      updateHazardDraft: (patch) =>
        set((s) => ({ hazardDraft: { ...s.hazardDraft, ...patch } })),
      resetHazardDraft: () => set({ hazardDraft: { ...DEFAULT_HAZARD_CONFIG } }),
      updateMissionDraft: (patch) =>
        set((s) => ({ missionDraft: { ...s.missionDraft, ...patch } })),
      setTheme: (theme) => set({ theme }),
      toggleTheme: () => set((s) => ({ theme: s.theme === "dark" ? "light" : "dark" })),
      togglePanel: (panel) =>
        set((s) => {
          if (panel === "left") return { leftPanelCollapsed: !s.leftPanelCollapsed };
          if (panel === "right") return { rightPanelCollapsed: !s.rightPanelCollapsed };
          return { bottomPanelCollapsed: !s.bottomPanelCollapsed };
        }),
      setPanelWidth: (panel, width) =>
        set(() => {
          const clamped = Math.max(260, Math.min(480, Math.round(width)));
          return panel === "left" ? { leftPanelWidth: clamped } : { rightPanelWidth: clamped };
        }),
      setActiveRightTab: (activeRightTab) => set({ activeRightTab }),
    }),
    {
      name: "lunaris-command-workspace-v1",
      partialize: (state) => ({
        theme: state.theme,
        globeMode: state.globeMode,
        renderView: state.renderView,
        activeDatasetId: state.activeDatasetId,
        activeAnalysisId: state.activeAnalysisId,
        enabledLayers: state.enabledLayers,
        layerOpacities: state.layerOpacities,
      }),
    }
  )
);
