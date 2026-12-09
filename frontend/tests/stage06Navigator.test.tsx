import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MissionNavigatorPanel } from "@/components/mission/MissionNavigatorPanel";
import { DEFAULT_MISSION_REQUIREMENTS } from "@/stores/workspaceStore";
import type { BuiltinMissionProfile, LandingOptimizationResult, RoverRouteResult } from "@/types/lunaris";

const PROFILES: BuiltinMissionProfile[] = [
  {
    profile_id: "heavy_lander_8m",
    display_name: "Heavy Lander (8m Illustrative)",
    mission_kind: "lander",
    profile_version: "1.0",
    body_shape: "rectangle",
    body_width_m: 8.0,
    body_length_m: 8.0,
    horizontal_clearance_margin_m: 2.0,
    max_slope_deg: 8.0,
    max_roughness_m: 0.8,
    min_hazardous_obstacle_m: 3.0,
    is_illustrative_profile: true,
    disclaimer: "Illustrative ONLY",
  },
  {
    profile_id: "standard_rover_illustrative",
    display_name: "Standard Surface Rover (2.0m Illustrative)",
    mission_kind: "rover",
    profile_version: "1.0",
    rover_width_m: 1.2,
    rover_length_m: 1.8,
    horizontal_clearance_m: 0.5,
    max_slope_deg: 12.0,
    max_roughness_m: 1.2,
    min_hazardous_obstacle_m: 2.0,
    unknown_terrain_policy: "BLOCKED",
    is_illustrative_profile: true,
    disclaimer: "Illustrative ONLY",
  },
];

const LANDING_ABSTAIN_RES: LandingOptimizationResult = {
  result_id: "lnd_test01",
  analysis_id: "an_demo",
  revision_id: "rev_0000_ai_baseline",
  hazard_version: 1,
  mission_cache_key: "abc123",
  cache_hit: false,
  ai_inference_reexecuted: false,
  profile: {},
  screening_mode: "strict_scientific",
  outcome_status: "INSUFFICIENT_EVIDENCE",
  gate_assessment: {
    outcome_status: "INSUFFICIENT_EVIDENCE",
    full_suitability_supported: false,
    exploratory_screening_permitted: true,
    blocking_reasons: ["DETECTABILITY_INSUFFICIENT: EXP-C fallback pending G1."],
    scientific_limitations: ["height_m unavailable (null)"],
    recommended_actions: ["Complete E01/E05 GPU validation"],
    nominal_obstacle_px: 5.0,
    applicable_empirical_recall: null,
    g1_validated: false,
    height_evidence_available: false,
    terrain_evidence_available: true,
  },
  candidates: [],
  exploratory_candidates: [],
  baselines: [
    {
      method_id: "fixed_threshold",
      method_label: "Baseline A — Fixed-Threshold",
      candidate_centers_considered: 100,
      method_accepted_positions: 40,
      exact_feasible_verified: 12,
      false_acceptance_count: 28,
      retained_candidate_fraction: 0.4,
      best_pose_nominal_clearance_m: 1.2,
      best_pose_obstacle_intersection_m2: 0.5,
      best_pose_unknown_fraction: 0.0,
      best_pose_reason_codes: ["MAPPED_OBSTACLE_INTERSECTION"],
      representative_pose_xy_theta: [0, 0, 0],
      representative_pose_px: [200, 200],
      notes: [],
    },
  ],
  search_diagnostics: { abstention_summary: "ABSTENTION: G1 validation pending." },
  coordinate_system_mode: "lunar_georeferenced",
  crs_id: "IAU_2015:30100",
  provenance: {},
  scientific_limitations: ["Not flight certified."],
  is_flight_certified: false,
  created_utc: "2026-12-09T00:00:00Z",
};

const ROVER_UNAVAILABLE_RES: RoverRouteResult = {
  result_id: "rov_test01",
  analysis_id: "an_demo",
  revision_id: "rev_0000_ai_baseline",
  hazard_version: 1,
  mission_cache_key: "rov123",
  cache_hit: false,
  ai_inference_reexecuted: false,
  status: "UNAVAILABLE",
  feasible: false,
  rover_profile: {},
  start_xy_m: [10, 10],
  end_xy_m: [100, 100],
  start_px: [140, 420],
  end_px: [680, 380],
  start_lon_lat_deg: null,
  end_lon_lat_deg: null,
  waypoints_projected_m: [],
  waypoints_px: [],
  waypoints_lon_lat_deg: null,
  elevation_profile_m: [],
  route_length_m: null,
  straight_line_distance_m: 127.28,
  total_route_cost: null,
  min_mapped_obstacle_clearance_m: null,
  slope_mean_deg: null,
  slope_max_deg: null,
  roughness_max_m: null,
  unknown_exposure_fraction: null,
  observed_coverage_fraction: 1.0,
  expanded_grid_nodes: 0,
  segment_checks: [],
  reason_codes: ["START_IN_UNKNOWN_TERRAIN"],
  explanation: "ABSTENTION: Start inside shadowed UNKNOWN region; endpoint preserved.",
  scientific_limitations: ["DEM 2.0 m/px baseline"],
  diagnostics: {},
  coordinate_system_mode: "lunar_georeferenced",
  crs_id: "IAU_2015:30100",
  traversability_grid_meta: { unknown_terrain_policy: "BLOCKED" },
  provenance: {},
  is_traversability_guaranteed: false,
  created_utc: "2026-12-09T00:00:00Z",
};

describe("Stage 06 LUNARIS Navigator Components", () => {
  it("preserves scientific abstention and baseline comparison transparency without certified safe badges", () => {
    const onRun = vi.fn();
    render(
      <MissionNavigatorPanel
        analysisId="an_demo"
        mode="LANDING"
        onSetMode={vi.fn()}
        profiles={PROFILES}
        selectedLanderProfileId="heavy_lander_8m"
        onSelectLanderProfileId={vi.fn()}
        landingScreeningMode="strict_scientific"
        onSetLandingScreeningMode={vi.fn()}
        landingResult={LANDING_ABSTAIN_RES}
        selectedCandidateId={null}
        onSelectCandidateId={vi.fn()}
        activeBaselineOverlay="lunaris_exact_footprint"
        onSetActiveBaselineOverlay={vi.fn()}
        isSubmittingLanding={false}
        onRunLandingOptimization={onRun}
        selectedRoverProfileId="standard_rover_illustrative"
        onSelectRoverProfileId={vi.fn()}
        roverStartPx={[140, 420]}
        roverDestPx={[680, 380]}
        roverPickTarget={null}
        onSetRoverPickTarget={vi.fn()}
        roverResult={null}
        isSubmittingRover={false}
        onRunRoverRoute={vi.fn()}
        onSwitchTo2D={vi.fn()}
        compatDraft={DEFAULT_MISSION_REQUIREMENTS}
        compatResult={null}
        gsdMPerPx={0.6}
        isCompatPending={false}
        onUpdateCompatDraft={vi.fn()}
        onAssessCompat={vi.fn()}
        theme="dark"
      />
    );

    expect(screen.getByText(/No Certified Official Landing Recommendations/i)).toBeTruthy();
    expect(screen.getByText(/False Accept: 28/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Run Landing Optimization/i }));
    expect(onRun).toHaveBeenCalledTimes(1);
  });

  it("displays explicit UNAVAILABLE abstention state & UNKNOWN BLOCKED policy in ROVER mode", () => {
    render(
      <MissionNavigatorPanel
        analysisId="an_demo"
        mode="ROVER"
        onSetMode={vi.fn()}
        profiles={PROFILES}
        selectedLanderProfileId="heavy_lander_8m"
        onSelectLanderProfileId={vi.fn()}
        landingScreeningMode="strict_scientific"
        onSetLandingScreeningMode={vi.fn()}
        landingResult={null}
        selectedCandidateId={null}
        onSelectCandidateId={vi.fn()}
        activeBaselineOverlay="lunaris_exact_footprint"
        onSetActiveBaselineOverlay={vi.fn()}
        isSubmittingLanding={false}
        onRunLandingOptimization={vi.fn()}
        selectedRoverProfileId="standard_rover_illustrative"
        onSelectRoverProfileId={vi.fn()}
        roverStartPx={[140, 420]}
        roverDestPx={[680, 380]}
        roverPickTarget={null}
        onSetRoverPickTarget={vi.fn()}
        roverResult={ROVER_UNAVAILABLE_RES}
        isSubmittingRover={false}
        onRunRoverRoute={vi.fn()}
        onSwitchTo2D={vi.fn()}
        compatDraft={DEFAULT_MISSION_REQUIREMENTS}
        compatResult={null}
        gsdMPerPx={0.6}
        isCompatPending={false}
        onUpdateCompatDraft={vi.fn()}
        onAssessCompat={vi.fn()}
        theme="dark"
      />
    );

    expect(screen.getByText(/Route Unavailable \(UNAVAILABLE\)/i)).toBeTruthy();
    expect(screen.getByText("BLOCKED", { exact: true })).toBeTruthy();
    expect(screen.getByText(/endpoint preserved/i)).toBeTruthy();
  });
});
