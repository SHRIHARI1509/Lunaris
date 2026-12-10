"use client";

import React, { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Footprints,
  Maximize2,
  Navigation,
  Rocket,
  Route as RouteIcon,
  ShieldAlert,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "@/components/shell/AppShell";
import { MissionCompatibilityPanel } from "@/components/scientific/MissionCompatibilityPanel";
import { Button, EmptyState, StatTile } from "@/components/ui/Primitives";
import Regional2DCanvas from "@/components/viewer/Regional2DCanvas";
import { useActiveSession } from "@/hooks/useActiveSession";
import {
  useBoulderSpatialQuery,
  useLandingResultsQuery,
  useLayersQuery,
  useMissionAssessMutation,
  useMissionCapabilitiesQuery,
  useMissionProfilesQuery,
  useOptimizeLandingMutation,
  usePlanRoverMutation,
  useRoverResultsQuery,
} from "@/hooks/useLunarisQueries";
import { useWorkspaceStore } from "@/stores/workspaceStore";
import type {
  LandingCandidateRecord,
  LandingOptimizationResult,
  RoverRouteResult,
} from "@/types/lunaris";

type MissionTab = "landing" | "footprint" | "rover";

const TABS: Array<{ id: MissionTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "landing", label: "Landing Sites", icon: Rocket },
  { id: "footprint", label: "Footprint Optimization", icon: Footprints },
  { id: "rover", label: "Rover Navigation", icon: Navigation },
];

function FootprintSvgPreview({
  widthM,
  lengthM,
  marginM,
  thetaDeg,
  isComputed,
}: {
  widthM: number;
  lengthM: number;
  marginM: number;
  thetaDeg: number;
  isComputed: boolean;
}) {
  const maxDim = Math.max(1, widthM + marginM * 2, lengthM + marginM * 2);
  const scale = 92 / maxDim;
  const bw = Math.max(12, widthM * scale);
  const bl = Math.max(12, lengthM * scale);
  const bufW = Math.max(bw + 8, (widthM + marginM * 2) * scale);
  const bufL = Math.max(bl + 8, (lengthM + marginM * 2) * scale);
  const footR = Math.max(3.5, Math.min(8, scale * 0.45));

  return (
    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-[var(--text-primary)]">
          SE(2) Geometry &amp; Orientation Preview
        </span>
        <span
          className={`rounded-full px-2 py-0.5 font-mono-tech text-[10px] ${
            isComputed
              ? "bg-emerald-500/15 text-[var(--status-green-text)]"
              : "bg-amber-500/15 text-[var(--status-amber-text)]"
          }`}
        >
          {isComputed ? "COMPUTED SE(2) RESULT" : "DRAFT PREVIEW (LOCAL SVG)"}
        </span>
      </div>

      <div className="flex items-center gap-4">
        <svg
          viewBox="0 0 140 140"
          className="h-32 w-32 shrink-0 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          aria-label="Spacecraft footprint geometry preview"
        >
          <line x1="70" y1="6" x2="70" y2="134" stroke="rgba(148,163,184,0.2)" strokeDasharray="3 3" />
          <line x1="6" y1="70" x2="134" y2="70" stroke="rgba(148,163,184,0.2)" strokeDasharray="3 3" />
          <g transform={`translate(70 70) rotate(${thetaDeg})`}>
            <rect
              x={-bufW / 2}
              y={-bufL / 2}
              width={bufW}
              height={bufL}
              rx={6}
              fill="rgba(101, 217, 240, 0.08)"
              stroke="var(--accent-primary)"
              strokeDasharray="4 3"
              strokeWidth={1.25}
            />
            <rect
              x={-bw / 2}
              y={-bl / 2}
              width={bw}
              height={bl}
              rx={3}
              fill="rgba(156, 140, 255, 0.22)"
              stroke="var(--accent-secondary)"
              strokeWidth={1.5}
            />
            {[
              [-bw / 2, -bl / 2],
              [bw / 2, -bl / 2],
              [-bw / 2, bl / 2],
              [bw / 2, bl / 2],
            ].map(([fx, fy], idx) => (
              <circle
                key={idx}
                cx={fx}
                cy={fy}
                r={footR}
                fill="var(--accent-primary)"
                fillOpacity={0.85}
              />
            ))}
            <line x1="0" y1="0" x2="0" y2={-bufL / 2 - 6} stroke="var(--accent-primary)" strokeWidth={1.5} />
            <polygon points={`0,${-bufL / 2 - 10} -3.5,${-bufL / 2 - 4} 3.5,${-bufL / 2 - 4}`} fill="var(--accent-primary)" />
          </g>
        </svg>

        <div className="min-w-0 flex-1 space-y-1.5 font-mono-tech text-[11px]">
          <div className="flex justify-between text-[var(--text-secondary)]">
            <span>Body</span>
            <span className="text-[var(--text-primary)]">
              {widthM.toFixed(1)}m × {lengthM.toFixed(1)}m
            </span>
          </div>
          <div className="flex justify-between text-[var(--text-secondary)]">
            <span>Clearance Buffer</span>
            <span className="text-[var(--text-primary)]">+{marginM.toFixed(2)}m</span>
          </div>
          <div className="flex justify-between text-[var(--text-secondary)]">
            <span>Yaw θ</span>
            <span className="text-[var(--accent-primary)]">{thetaDeg.toFixed(0)}°</span>
          </div>
          <p className="pt-1 font-sans text-[10px] leading-relaxed text-[var(--text-muted)]">
            {isComputed
              ? "Reflects selected candidate orientation from backend Shapely SE(2) evaluation."
              : "Adjust preview parameters or run SE(2) optimization to compute terrain intersection."}
          </p>
        </div>
      </div>
    </div>
  );
}

function MissionPlannerInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get("tab");
  const activeTab: MissionTab =
    rawTab === "footprint" || rawTab === "rover" ? rawTab : "landing";

  const { effectiveAnalysisId, activeAnalysis } = useActiveSession();
  const isCompleted =
    activeAnalysis?.execution_state === "COMPLETED" ||
    activeAnalysis?.execution_state === "COMPLETED_WITH_LIMITATIONS";
  const {
    missionDraft,
    updateMissionDraft,
    selectedLanderProfileId,
    setSelectedLanderProfileId,
    landingScreeningMode,
    setLandingScreeningMode,
    selectedCandidateId,
    setSelectedCandidateId,
    activeBaselineOverlay,
    setActiveBaselineOverlay,
    selectedRoverProfileId,
    setSelectedRoverProfileId,
    roverStartPx,
    setRoverStartPx,
    roverDestPx,
    setRoverDestPx,
    roverPickTarget,
    setRoverPickTarget,
    setSelectedSimCandidateId,
    selectedBoulderId,
    selectBoulder,
    hoveredBoulderId,
    setActiveJobId,
  } = useWorkspaceStore();

  const profiles = useMissionProfilesQuery();
  const capabilities = useMissionCapabilitiesQuery(isCompleted ? effectiveAnalysisId : null);
  const layers = useLayersQuery(isCompleted ? effectiveAnalysisId : null);
  const boulders = useBoulderSpatialQuery(
    isCompleted ? effectiveAnalysisId : null,
    { minConfidence: null, minDiameterM: null, geometryMode: "full" }
  );
  const landingResults = useLandingResultsQuery(isCompleted ? effectiveAnalysisId : null);
  const roverResults = useRoverResultsQuery(isCompleted ? effectiveAnalysisId : null);

  const missionAssess = useMissionAssessMutation(effectiveAnalysisId);
  const optimizeLanding = useOptimizeLandingMutation(effectiveAnalysisId);
  const planRover = usePlanRoverMutation(effectiveAnalysisId);

  const allProfiles = useMemo(() => profiles.data?.profiles ?? [], [profiles.data]);
  const landerProfiles = useMemo(
    () => allProfiles.filter((p) => p.mission_kind !== "rover"),
    [allProfiles]
  );
  const roverProfiles = useMemo(
    () => allProfiles.filter((p) => p.mission_kind === "rover"),
    [allProfiles]
  );

  const activeLanderPreset =
    landerProfiles.find((p) => p.profile_id === selectedLanderProfileId) ?? landerProfiles[0];
  const activeRoverPreset =
    roverProfiles.find((p) => p.profile_id === selectedRoverProfileId) ?? roverProfiles[0];

  const rawLatestLanding = landingResults.data?.latest ?? landingResults.data?.results?.[0] ?? null;
  const latestLanding: LandingOptimizationResult | null =
    rawLatestLanding && "candidates" in rawLatestLanding ? rawLatestLanding : null;
  const rawLatestRover = roverResults.data?.latest ?? roverResults.data?.results?.[0] ?? null;
  const latestRover: RoverRouteResult | null =
    rawLatestRover && "waypoints_px" in rawLatestRover ? rawLatestRover : null;

  const displayedCandidates: LandingCandidateRecord[] = useMemo(() => {
    if (!latestLanding) return [];
    return latestLanding.candidates.length > 0
      ? latestLanding.candidates
      : latestLanding.exploratory_candidates;
  }, [latestLanding]);

  const selectedCandidate = useMemo(
    () =>
      displayedCandidates.find((c) => c.candidate_id === selectedCandidateId) ??
      displayedCandidates[0] ??
      null,
    [displayedCandidates, selectedCandidateId]
  );

  // Local draft controls for Footprint Optimization
  const [useCustomLander, setUseCustomLander] = useState(false);
  const [customWidthM, setCustomWidthM] = useState(4.0);
  const [customLengthM, setCustomLengthM] = useState(4.0);
  const [customMarginM, setCustomMarginM] = useState(1.0);
  const [customSlopeDeg, setCustomSlopeDeg] = useState(10.0);
  const [customMinObsM, setCustomMinObsM] = useState(2.0);
  const [draftThetaDeg, setDraftThetaDeg] = useState(0);
  const [showCompatPanel, setShowCompatPanel] = useState(false);

  // Rover overrides
  const [allowExploratoryRover, setAllowExploratoryRover] = useState(false);
  const [customRoverSlopeDeg, setCustomRoverSlopeDeg] = useState<number | null>(null);
  const [customRoverClearanceM, setCustomRoverClearanceM] = useState<number | null>(null);

  // Canvas overlay mode
  const [canvasLayer, setCanvasLayer] = useState<"orthomosaic" | "slope" | "hazard_composite">("orthomosaic");
  const [cameraCommand, setCameraCommand] = useState<{ kind: string; seq: number } | null>(
    null
  );

  const enabledLayers = useMemo(() => {
    const base: Record<string, boolean> = {
      orthomosaic: true,
      boulder_overlay: true,
    };
    if (canvasLayer === "slope") base.slope = true;
    if (canvasLayer === "hazard_composite") base.hazard_composite = true;
    return base;
  }, [canvasLayer]);

  const layerOpacities = useMemo(
    () => ({
      orthomosaic: 1,
      boulder_overlay: 0.72,
      slope: 0.55,
      hazard_composite: 0.55,
    }),
    []
  );

  const heightEntry = capabilities.data?.capabilities?.entries?.["height_aware_clearance"];
  const heightSupported = Boolean(heightEntry && heightEntry.missing_inputs.length === 0);

  const previewWidth = useCustomLander ? customWidthM : (activeLanderPreset?.body_width_m ?? 4.0);
  const previewLength = useCustomLander ? customLengthM : (activeLanderPreset?.body_length_m ?? 4.0);
  const previewMargin = useCustomLander
    ? customMarginM
    : (activeLanderPreset?.horizontal_clearance_margin_m ?? 1.0);
  const previewIsComputed = Boolean(
    selectedCandidate && !useCustomLander && Math.abs(draftThetaDeg - selectedCandidate.evaluation.theta_deg) < 0.5
  );

  const setTab = (t: MissionTab) => {
    router.replace(`/mission?tab=${t}`, { scroll: false });
  };

  const handleRunLanding = () => {
    optimizeLanding.mutate(
      {
        profile_id: selectedLanderProfileId,
        custom_profile: useCustomLander
          ? {
              body_width_m: customWidthM,
              body_length_m: customLengthM,
              horizontal_clearance_margin_m: customMarginM,
              max_slope_deg: customSlopeDeg,
              min_hazardous_obstacle_m: customMinObsM,
            }
          : null,
        screening_mode: landingScreeningMode,
      },
      {
        onSuccess: (res) => {
          if (res?.job_id) setActiveJobId(res.job_id);
        },
      }
    );
  };

  const handleRunRover = () => {
    const start = roverStartPx ?? [160, 220];
    const dest = roverDestPx ?? [620, 560];
    planRover.mutate(
      {
        profile_id: selectedRoverProfileId,
        custom_profile:
          customRoverSlopeDeg !== null || customRoverClearanceM !== null
            ? {
                ...(customRoverSlopeDeg !== null ? { max_slope_deg: customRoverSlopeDeg } : {}),
                ...(customRoverClearanceM !== null
                  ? { min_ground_clearance_m: customRoverClearanceM }
                  : {}),
              }
            : null,
        start: { px: start[0], py: start[1] },
        destination: { px: dest[0], py: dest[1] },
        allow_exploratory_mapped_only: allowExploratoryRover,
      },
      {
        onSuccess: (res) => {
          if (res?.job_id) setActiveJobId(res.job_id);
        },
      }
    );
  };

  const roverChartData = useMemo(() => {
    if (!latestRover) return [];
    const elev = latestRover.elevation_profile_m ?? [];
    const segs = latestRover.segment_checks ?? [];
    const count = Math.max(elev.length, segs.length);
    if (count === 0) return [];
    const rows: Array<{ step: string; elevationM: number | null; slopeDeg: number | null }> = [];
    for (let i = 0; i < count; i++) {
      rows.push({
        step: `#${i + 1}`,
        elevationM: elev[i] !== undefined && elev[i] !== null ? Number(elev[i]!.toFixed(2)) : null,
        slopeDeg:
          segs[i]?.max_slope_deg !== undefined && segs[i]?.max_slope_deg !== null
            ? Number(segs[i].max_slope_deg!.toFixed(2))
            : null,
      });
    }
    return rows;
  }, [latestRover]);

  return (
    <AppShell
      title="Mission Planner"
      subtitle="Landing Sites, SE(2) Footprint & Rover A*"
      topBarActions={
        <Button size="xs" variant="ghost" onClick={() => router.push("/simulation")}>
          Simulation Lab →
        </Button>
      }
    >
      <div className="mx-auto max-w-[1440px] space-y-5">
        {/* Secondary Page Navigation inside main (never in TopBar) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
          <div
            role="tablist"
            aria-label="Mission Planner sections"
            className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1"
          >
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[var(--status-amber-text)]">
              <ShieldAlert className="h-3 w-3" />
              Illustrative screening · Not flight certified (G1/G2 unpassed)
            </span>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile
            label="Landing Candidates"
            value={displayedCandidates.length}
            mono
            tone="cyan"
            hint={
              latestLanding
                ? `Outcome: ${latestLanding.outcome_status}`
                : "Run SE(2) landing screening"
            }
          />
          <StatTile
            label="Best Nominal Clearance"
            value={
              selectedCandidate
                ? `${selectedCandidate.evaluation.nominal_clearance_m.toFixed(2)} m`
                : "—"
            }
            mono
            hint={
              selectedCandidate
                ? `Pose θ = ${selectedCandidate.evaluation.theta_deg.toFixed(0)}°`
                : "Select or run optimization"
            }
          />
          <StatTile
            label="Rover A* Route"
            value={
              latestRover?.route_length_m != null
                ? `${latestRover.route_length_m.toFixed(1)} m`
                : latestRover?.status ?? "—"
            }
            mono
            hint={
              latestRover
                ? `Slope max ${latestRover.slope_max_deg?.toFixed(1) ?? "—"}°`
                : "Pick start & destination"
            }
          />
          <StatTile
            label="3D Height Gate"
            value={heightSupported ? "Available" : "Null (2D Only)"}
            tone="amber"
            hint={
              heightSupported
                ? "Height-aware clearance active"
                : heightEntry?.missing_inputs?.join(", ") || "Solar geometry unavailable"
            }
          />
        </div>

        {/* Main Split Layout: Large 2D Terrain Canvas + Contextual Control Panel */}
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left: Interactive Lunar 2D Terrain Viewport */}
          <div className="lg:col-span-7 xl:col-span-8">
            <div className="relative h-[460px] overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:h-[640px]">
              {/* Compact Floating Overlay Bar */}
              <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-wrap items-center justify-between gap-2">
                <div className="pointer-events-auto inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 p-1 backdrop-blur-md">
                  {(
                    [
                      { id: "orthomosaic", label: "Ortho" },
                      { id: "slope", label: "Slope" },
                      { id: "hazard_composite", label: "Hazard" },
                    ] as const
                  ).map((layerOpt) => (
                    <button
                      key={layerOpt.id}
                      type="button"
                      onClick={() => setCanvasLayer(layerOpt.id)}
                      className={`rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                        canvasLayer === layerOpt.id
                          ? "bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {layerOpt.label}
                    </button>
                  ))}
                </div>

                <div className="pointer-events-auto flex items-center gap-1.5">
                  {activeTab === "rover" && roverPickTarget && (
                    <span className="rounded-md border border-[var(--accent-primary)]/50 bg-[var(--accent-primary)]/15 px-2.5 py-1 text-[11px] font-medium text-[var(--accent-primary)] backdrop-blur-md">
                      Click terrain to set Rover {roverPickTarget.toUpperCase()}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setCameraCommand({ kind: "fit", seq: Date.now() })}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-2.5 py-1 text-[11px] text-[var(--text-secondary)] backdrop-blur-md hover:text-[var(--text-primary)]"
                    title="Fit terrain to viewport"
                  >
                    <Maximize2 className="h-3 w-3" />
                    Fit
                  </button>
                </div>
              </div>

              {isCompleted && effectiveAnalysisId ? (
                <Regional2DCanvas
                  analysisId={effectiveAnalysisId}
                  layers={layers.data?.layers ?? []}
                  enabledLayers={enabledLayers}
                  layerOpacities={layerOpacities}
                  boulders={boulders.data?.features ?? []}
                  selectedBoulderId={selectedBoulderId}
                  hoveredBoulderId={hoveredBoulderId}
                  showPolygons={true}
                  showCentroids={false}
                  activeInspectLayerId={canvasLayer}
                  cameraCommand={cameraCommand}
                  landingResult={latestLanding}
                  selectedCandidateId={selectedCandidate?.candidate_id ?? null}
                  activeBaselineOverlay={activeBaselineOverlay}
                  roverResult={latestRover}
                  roverStartPx={roverStartPx}
                  roverDestPx={roverDestPx}
                  roverPickTarget={activeTab === "rover" ? roverPickTarget : null}
                  onSelectLandingCandidate={(id) => setSelectedCandidateId(id)}
                  onPickRoverPointPx={(px) => {
                    if (roverPickTarget === "start") setRoverStartPx(px);
                    if (roverPickTarget === "destination") setRoverDestPx(px);
                    setRoverPickTarget(null);
                  }}
                  onSelectBoulder={selectBoulder}
                  onSelectCell={() => {}}
                />
              ) : (
                <div className="flex h-full items-center justify-center p-6">
                  <EmptyState
                    title="Completed Analysis Required"
                    description="Select or complete an analysis session in Analysis Studio before screening landing sites or rover paths."
                    action={
                      <Button size="sm" onClick={() => router.push("/analysis")}>
                        Open Analysis Studio →
                      </Button>
                    }
                  />
                </div>
              )}
            </div>
          </div>

          {/* Right: Contextual Tab Controls & Results */}
          <div className="space-y-4 lg:col-span-5 xl:col-span-4">
            {activeTab === "landing" && (
              <>
                {/* Screening Controls Card */}
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                      Landing Screening Setup
                    </h2>
                    <button
                      type="button"
                      onClick={() => setShowCompatPanel((v) => !v)}
                      className="text-[11px] font-medium text-[var(--accent-primary)] hover:underline"
                    >
                      {showCompatPanel ? "Hide Requirements" : "Mission Requirements"}
                    </button>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block space-y-1 text-xs">
                      <span className="text-[var(--text-secondary)]">Lander Preset</span>
                      <select
                        aria-label="Lander Preset"
                        value={selectedLanderProfileId}
                        onChange={(e) => setSelectedLanderProfileId(e.target.value)}
                        className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                      >
                        {landerProfiles.map((p) => (
                          <option key={p.profile_id} value={p.profile_id}>
                            {p.display_name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block space-y-1 text-xs">
                      <span className="text-[var(--text-secondary)]">Screening Gate</span>
                      <select
                        aria-label="Landing Screening Gate"
                        value={landingScreeningMode}
                        onChange={(e) =>
                          setLandingScreeningMode(
                            e.target.value as "strict_scientific" | "exploratory_mapped_only"
                          )
                        }
                        className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                      >
                        <option value="strict_scientific">Strict Scientific (Abstain G1/G2)</option>
                        <option value="exploratory_mapped_only">Exploratory Mapped-Only</option>
                      </select>
                    </label>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[11px] text-[var(--text-secondary)]">Canvas Baseline Overlay</span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: "lunaris_exact_footprint", label: "Exact SE(2)" },
                          { id: "fixed_threshold", label: "Fixed Thresh" },
                          { id: "centre_point", label: "Centre Point" },
                        ] as const
                      ).map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => setActiveBaselineOverlay(b.id)}
                          className={`rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                            activeBaselineOverlay === b.id
                              ? "border-[var(--accent-primary)]/60 bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]"
                              : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                          }`}
                        >
                          {b.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleRunLanding}
                    disabled={!effectiveAnalysisId || optimizeLanding.isPending}
                    className="w-full"
                  >
                    {optimizeLanding.isPending ? "Running SE(2) Screening…" : "Run SE(2) Landing Screening"}
                  </Button>

                  {optimizeLanding.error && (
                    <p className="text-xs text-[var(--status-red-text)]">
                      {optimizeLanding.error instanceof Error
                        ? optimizeLanding.error.message
                        : "Landing optimization failed"}
                    </p>
                  )}
                </div>

                {showCompatPanel && (
                  <MissionCompatibilityPanel
                    draft={missionDraft}
                    onUpdateDraft={updateMissionDraft}
                    onAssess={(req) => missionAssess.mutate(req)}
                    isPending={missionAssess.isPending}
                    result={(missionAssess.data as unknown as Record<string, unknown>) ?? null}
                    error={missionAssess.error instanceof Error ? missionAssess.error.message : null}
                    gsdMPerPx={null}
                  />
                )}

                {/* Candidate Rankings */}
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                      Ranked Landing Candidates
                    </h2>
                    {latestLanding && (
                      <span className="font-mono-tech text-[10px] text-[var(--text-secondary)]">
                        {latestLanding.outcome_status}
                      </span>
                    )}
                  </div>

                  {latestLanding?.gate_assessment?.blocking_reasons?.length ? (
                    <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-[var(--status-amber-text)]">
                      <div className="flex items-center gap-1.5 font-medium">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        Strict Scientific Gate Notice
                      </div>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4">
                        {latestLanding.gate_assessment.blocking_reasons.slice(0, 3).map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {displayedCandidates.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[var(--text-secondary)]">
                      No candidates computed for the active filter. Run Exploratory Mapped-Only or adjust footprint dimensions.
                    </p>
                  ) : (
                    <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                      {displayedCandidates.map((cand, idx) => {
                        const active = selectedCandidate?.candidate_id === cand.candidate_id;
                        return (
                          <div
                            key={cand.candidate_id}
                            className={`rounded-lg border p-2.5 text-xs transition-colors ${
                              active
                                ? "border-[var(--accent-primary)]/60 bg-[var(--accent-primary)]/10"
                                : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedCandidateId(cand.candidate_id);
                                  setDraftThetaDeg(cand.evaluation.theta_deg);
                                }}
                                className="flex min-w-0 flex-1 items-center gap-2 text-left"
                              >
                                <span className="font-mono-tech font-semibold text-[var(--accent-primary)]">
                                  #{cand.rank ?? idx + 1}
                                </span>
                                <span className="truncate font-mono-tech text-[11px] text-[var(--text-primary)]">
                                  {cand.candidate_id}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedSimCandidateId(cand.candidate_id);
                                  router.push("/simulation?tab=touchdown");
                                }}
                                className="shrink-0 rounded bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent-primary)] hover:underline"
                              >
                                Simulate →
                              </button>
                            </div>
                            <div className="mt-1.5 grid grid-cols-3 gap-2 font-mono-tech text-[10px] text-[var(--text-secondary)]">
                              <span>Clr {cand.evaluation.nominal_clearance_m.toFixed(2)}m</span>
                              <span>θ = {cand.evaluation.theta_deg.toFixed(0)}°</span>
                              <span>
                                Slope{" "}
                                {cand.evaluation.terrain_stats?.slope_max_deg != null
                                  ? `${cand.evaluation.terrain_stats.slope_max_deg.toFixed(1)}°`
                                  : "—"}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {latestLanding?.baselines?.length ? (
                    <div className="border-t border-[var(--border-subtle)] pt-3">
                      <div className="mb-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
                        Baseline Method Comparison
                      </div>
                      <div className="space-y-1 font-mono-tech text-[10px]">
                        {latestLanding.baselines.map((b) => (
                          <div
                            key={b.method_id}
                            className="flex items-center justify-between rounded bg-[var(--bg-canvas)] px-2 py-1"
                          >
                            <span className="text-[var(--text-primary)]">{b.method_label}</span>
                            <span className="text-[var(--text-secondary)]">
                              {b.exact_feasible_verified}/{b.method_accepted_positions} verified · false{" "}
                              {b.false_acceptance_count}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              </>
            )}

            {activeTab === "footprint" && (
              <div className="space-y-4">
                <FootprintSvgPreview
                  widthM={previewWidth}
                  lengthM={previewLength}
                  marginM={previewMargin}
                  thetaDeg={draftThetaDeg}
                  isComputed={previewIsComputed}
                />

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
                  <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                    SE(2) Footprint Parameters
                  </h2>

                  <label className="block space-y-1 text-xs">
                    <div className="flex justify-between text-[var(--text-secondary)]">
                      <span>Preview Orientation θ</span>
                      <span className="font-mono-tech text-[var(--text-primary)]">{draftThetaDeg.toFixed(0)}°</span>
                    </div>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      step={15}
                      value={draftThetaDeg}
                      onChange={(e) => setDraftThetaDeg(Number(e.target.value))}
                      className="w-full accent-[var(--accent-primary)]"
                    />
                  </label>

                  <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                    <input
                      type="checkbox"
                      checked={useCustomLander}
                      onChange={(e) => setUseCustomLander(e.target.checked)}
                    />
                    Override preset with custom lander geometry
                  </label>

                  {useCustomLander && (
                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <label className="space-y-1">
                        <span className="text-[11px] text-[var(--text-secondary)]">Body Width (m)</span>
                        <input
                          type="number"
                          step={0.5}
                          min={0.5}
                          max={40}
                          value={customWidthM}
                          onChange={(e) => setCustomWidthM(Number(e.target.value) || 2)}
                          className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 font-mono-tech"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] text-[var(--text-secondary)]">Body Length (m)</span>
                        <input
                          type="number"
                          step={0.5}
                          min={0.5}
                          max={40}
                          value={customLengthM}
                          onChange={(e) => setCustomLengthM(Number(e.target.value) || 2)}
                          className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 font-mono-tech"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] text-[var(--text-secondary)]">Clearance Margin (m)</span>
                        <input
                          type="number"
                          step={0.25}
                          min={0}
                          max={20}
                          value={customMarginM}
                          onChange={(e) => setCustomMarginM(Number(e.target.value) || 0)}
                          className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 font-mono-tech"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] text-[var(--text-secondary)]">Max Slope (°)</span>
                        <input
                          type="number"
                          step={1}
                          min={1}
                          max={45}
                          value={customSlopeDeg}
                          onChange={(e) => setCustomSlopeDeg(Number(e.target.value) || 10)}
                          className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 font-mono-tech"
                        />
                      </label>
                      <label className="col-span-2 space-y-1">
                        <span className="text-[11px] text-[var(--text-secondary)]">Min Hazardous Obstacle (m)</span>
                        <input
                          type="number"
                          step={0.1}
                          min={0.3}
                          max={10}
                          value={customMinObsM}
                          onChange={(e) => setCustomMinObsM(Number(e.target.value) || 2)}
                          className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 font-mono-tech"
                        />
                      </label>
                    </div>
                  )}

                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleRunLanding}
                    disabled={!effectiveAnalysisId || optimizeLanding.isPending}
                    className="w-full"
                  >
                    {optimizeLanding.isPending ? "Optimizing SE(2) Footprint…" : "Optimize SE(2) Footprint"}
                  </Button>
                </div>

                {/* Height Gate Scientific Abstention */}
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-[var(--status-amber-text)]">
                  <div className="font-medium">3D Underbody Height Clearance Gate</div>
                  <p className="mt-1 leading-relaxed opacity-90">
                    {heightSupported
                      ? "Height-aware clearance is supported on this dataset."
                      : "Individual boulder height_m remains null because acquisition-specific solar geometry is unavailable. 2D horizontal SE(2) clearance is enforced; 3D underbody clearance abstains."}
                  </p>
                </div>
              </div>
            )}

            {activeTab === "rover" && (
              <div className="space-y-4">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
                  <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                    Rover A* Route Planning
                  </h2>

                  <label className="block space-y-1 text-xs">
                    <span className="text-[var(--text-secondary)]">Illustrative Rover Preset</span>
                    <select
                      aria-label="Rover Preset"
                      value={selectedRoverProfileId}
                      onChange={(e) => setSelectedRoverProfileId(e.target.value)}
                      className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                    >
                      {roverProfiles.map((p) => (
                        <option key={p.profile_id} value={p.profile_id}>
                          {p.display_name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="space-y-1">
                      <span className="text-[11px] text-[var(--text-secondary)]">Start (px)</span>
                      <div className="flex gap-1">
                        <input
                          type="number"
                          aria-label="Start X pixel"
                          value={roverStartPx?.[0] ?? 160}
                          onChange={(e) =>
                            setRoverStartPx([Number(e.target.value) || 0, roverStartPx?.[1] ?? 220])
                          }
                          className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 font-mono-tech text-[11px]"
                        />
                        <input
                          type="number"
                          aria-label="Start Y pixel"
                          value={roverStartPx?.[1] ?? 220}
                          onChange={(e) =>
                            setRoverStartPx([roverStartPx?.[0] ?? 160, Number(e.target.value) || 0])
                          }
                          className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 font-mono-tech text-[11px]"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setRoverPickTarget(roverPickTarget === "start" ? null : "start")
                        }
                        className={`w-full rounded border px-2 py-1 text-[11px] font-medium ${
                          roverPickTarget === "start"
                            ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                        }`}
                      >
                        {roverPickTarget === "start" ? "Click Map Now…" : "Pick Start on Map"}
                      </button>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[11px] text-[var(--text-secondary)]">Destination (px)</span>
                      <div className="flex gap-1">
                        <input
                          type="number"
                          aria-label="Destination X pixel"
                          value={roverDestPx?.[0] ?? 620}
                          onChange={(e) =>
                            setRoverDestPx([Number(e.target.value) || 0, roverDestPx?.[1] ?? 560])
                          }
                          className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 font-mono-tech text-[11px]"
                        />
                        <input
                          type="number"
                          aria-label="Destination Y pixel"
                          value={roverDestPx?.[1] ?? 560}
                          onChange={(e) =>
                            setRoverDestPx([roverDestPx?.[0] ?? 620, Number(e.target.value) || 0])
                          }
                          className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 font-mono-tech text-[11px]"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setRoverPickTarget(roverPickTarget === "destination" ? null : "destination")
                        }
                        className={`w-full rounded border px-2 py-1 text-[11px] font-medium ${
                          roverPickTarget === "destination"
                            ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                        }`}
                      >
                        {roverPickTarget === "destination" ? "Click Map Now…" : "Pick Dest on Map"}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <label className="space-y-1">
                      <span className="text-[11px] text-[var(--text-secondary)]">Max Slope (°)</span>
                      <input
                        type="number"
                        step={1}
                        min={1}
                        max={45}
                        placeholder={String(activeRoverPreset?.max_slope_deg ?? 15)}
                        value={customRoverSlopeDeg ?? ""}
                        onChange={(e) =>
                          setCustomRoverSlopeDeg(e.target.value === "" ? null : Number(e.target.value))
                        }
                        className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 font-mono-tech text-[11px]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[var(--text-secondary)]">Ground Clr (m)</span>
                      <input
                        type="number"
                        step={0.05}
                        min={0.05}
                        max={3}
                        placeholder="0.35"
                        value={customRoverClearanceM ?? ""}
                        onChange={(e) =>
                          setCustomRoverClearanceM(e.target.value === "" ? null : Number(e.target.value))
                        }
                        className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 font-mono-tech text-[11px]"
                      />
                    </label>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                    <input
                      type="checkbox"
                      checked={allowExploratoryRover}
                      onChange={(e) => setAllowExploratoryRover(e.target.checked)}
                    />
                    Allow exploratory mapped-only traversal screening
                  </label>

                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleRunRover}
                    disabled={!effectiveAnalysisId || planRover.isPending}
                    className="w-full"
                  >
                    <RouteIcon className="h-3.5 w-3.5" />
                    {planRover.isPending ? "Planning A* Route…" : "Plan A* Rover Route"}
                  </Button>

                  {planRover.error && (
                    <p className="text-xs text-[var(--status-red-text)]">
                      {planRover.error instanceof Error ? planRover.error.message : "Rover route planning failed"}
                    </p>
                  )}
                </div>

                {latestRover && (
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                        Computed Route Summary
                      </h3>
                      <span className="font-mono-tech text-[10px] text-[var(--accent-primary)]">
                        {latestRover.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 font-mono-tech text-[11px]">
                      <div className="rounded bg-[var(--bg-canvas)] p-2">
                        <div className="text-[10px] text-[var(--text-secondary)]">Length</div>
                        <div className="text-[var(--text-primary)]">
                          {latestRover.route_length_m != null
                            ? `${latestRover.route_length_m.toFixed(1)} m`
                            : "—"}
                        </div>
                      </div>
                      <div className="rounded bg-[var(--bg-canvas)] p-2">
                        <div className="text-[10px] text-[var(--text-secondary)]">Min Clearance</div>
                        <div className="text-[var(--text-primary)]">
                          {latestRover.min_mapped_obstacle_clearance_m != null
                            ? `${latestRover.min_mapped_obstacle_clearance_m.toFixed(2)} m`
                            : "—"}
                        </div>
                      </div>
                      <div className="rounded bg-[var(--bg-canvas)] p-2">
                        <div className="text-[10px] text-[var(--text-secondary)]">Max Slope</div>
                        <div className="text-[var(--text-primary)]">
                          {latestRover.slope_max_deg != null
                            ? `${latestRover.slope_max_deg.toFixed(1)}°`
                            : "—"}
                        </div>
                      </div>
                      <div className="rounded bg-[var(--bg-canvas)] p-2">
                        <div className="text-[10px] text-[var(--text-secondary)]">Expanded Nodes</div>
                        <div className="text-[var(--text-primary)]">
                          {latestRover.expanded_grid_nodes.toLocaleString()}
                        </div>
                      </div>
                    </div>

                    {roverChartData.length > 1 && (
                      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5">
                        <div className="mb-1 text-[10px] font-medium text-[var(--text-secondary)]">
                          Route Segment Slope (°)
                        </div>
                        <div className="h-32 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={roverChartData}>
                              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                              <XAxis dataKey="step" tick={{ fontSize: 10, fill: "#94a3b8" }} />
                              <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} width={32} />
                              <Tooltip
                                contentStyle={{
                                  backgroundColor: "#11151e",
                                  borderColor: "rgba(148,163,184,0.25)",
                                  fontSize: 11,
                                }}
                              />
                              <Area
                                type="monotone"
                                dataKey="slopeDeg"
                                name="Max Slope (°)"
                                stroke="#65d9f0"
                                fill="#65d9f0"
                                fillOpacity={0.18}
                                connectNulls={false}
                              />
                            </AreaChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    )}

                    <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      {latestRover.explanation}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

export default function MissionPlannerPage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-[var(--text-secondary)]">Loading Mission Planner…</div>}>
      <MissionPlannerInner />
    </Suspense>
  );
}
