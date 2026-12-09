"""Coarse candidate generation with inscribed-bound EDT screening (Task 05)."""
from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any

import numpy as np

from science.mission.evidence import MissionEvidenceBundle
from science.mission.profiles import SpacecraftProfile


@dataclass(frozen=True)
class CandidateSearchConfig:
    """Bounded coarse-to-fine landing search parameters (Task 05 & Task 10)."""

    position_step_m: float = 1.0
    orientation_step_deg: float = 15.0
    refinement_position_step_m: float = 0.5
    refinement_orientation_step_deg: float = 5.0
    top_k: int = 5
    min_separation_m: float = 6.0
    max_coarse_orient_candidates: int = 3500
    max_exact_checks: int = 6000
    roi_bounds_projected_m: tuple[float, float, float, float] | None = None

    def __post_init__(self) -> None:
        if not (0.25 <= self.position_step_m <= 20.0):
            raise ValueError(f"position_step_m must be in [0.25, 20.0]: {self.position_step_m}")
        if not (1.0 <= self.orientation_step_deg <= 90.0):
            raise ValueError(f"orientation_step_deg must be in [1.0, 90.0]: {self.orientation_step_deg}")
        if not (1 <= self.top_k <= 25):
            raise ValueError(f"top_k must be in [1, 25]: {self.top_k}")


@dataclass(frozen=True)
class CoarseCandidateGridResult:
    """Candidate `(x_m, y_m)` centers & exact rejection telemetry from coarse raster screening."""

    surviving_xy_m: list[tuple[float, float]]
    orientations_deg: list[float]
    centers_generated: int
    centers_rejected_coarse: int
    rejection_breakdown: dict[str, int]


def generate_coarse_candidates(
    profile: SpacecraftProfile,
    evidence: MissionEvidenceBundle,
    search_cfg: CandidateSearchConfig,
) -> CoarseCandidateGridResult:
    """Generate candidate grid centers, rejecting strictly via inscribed radius (safe lower bound) + boundary/terrain."""
    grid = evidence.grid
    minx, miny, maxx, maxy = grid.bounds_projected_m
    if search_cfg.roi_bounds_projected_m is not None:
        rminx, rminy, rmaxx, rmaxy = search_cfg.roi_bounds_projected_m
        minx, miny = max(minx, rminx), max(miny, rminy)
        maxx, maxy = min(maxx, rmaxx), min(maxy, rmaxy)

    step = float(search_cfg.position_step_m)
    xs = np.arange(minx + 0.5 * step, maxx - 1e-6, step, dtype=np.float64)
    ys = np.arange(maxy - 0.5 * step, miny + 1e-6, -step, dtype=np.float64)

    # Safe lower-bound inscribed clearance + grid half-diagonal slack so non-circular rotated footprints are NEVER falsely rejected!
    grid_diag_slack = 0.75 * math.hypot(grid.cell_size_x_m, grid.cell_size_y_m)
    safe_min_obs_dist = max(0.0, profile.nominal_inscribed_radius_m - grid_diag_slack)

    # Build angle sweep; circular hulls without asymmetric feet need only 1 orientation unless asymmetric legs exist
    is_rotationally_invariant = (
        profile.body_shape == "circle" and len(profile.landing_feet) == 0
    )
    if is_rotationally_invariant:
        angles = [0.0]
    else:
        n_ang = max(1, int(round(360.0 / search_cfg.orientation_step_deg)))
        angles = [round((i * 360.0) / n_ang, 3) for i in range(n_ang)]

    survivors: list[tuple[float, float]] = []
    rejected = {
        "outside_observed_region": 0,
        "inscribed_obstacle_clearance": 0,
        "unknown_terrain_center": 0,
        "terrain_slope_center": 0,
    }
    generated = 0

    for y_m in ys:
        for x_m in xs:
            generated += 1
            cell = grid.projected_to_cell(float(x_m), float(y_m))
            if cell is None:
                rejected["outside_observed_region"] += 1
                continue
            col, row = cell
            if not evidence.observed_mask[row, col]:
                rejected["outside_observed_region"] += 1
                continue
            if profile.max_unknown_exposure_fraction == 0.0 and evidence.unknown_evidence_mask[row, col]:
                rejected["unknown_terrain_center"] += 1
                continue
            if float(evidence.distance_to_obstacle_m[row, col]) < safe_min_obs_dist - 1e-6:
                rejected["inscribed_obstacle_clearance"] += 1
                continue
            if profile.require_terrain_evidence and evidence.terrain_available:
                if evidence.terrain_valid_mask[row, col]:
                    s_val = float(evidence.slope_deg[row, col])
                    if math.isfinite(s_val) and s_val > profile.max_slope_deg + 1.5:
                        # Generous tolerance at center only; exact footprint slope checks every overlapped DEM cell
                        rejected["terrain_slope_center"] += 1
                        continue
            survivors.append((float(x_m), float(y_m)))

    return CoarseCandidateGridResult(
        surviving_xy_m=survivors,
        orientations_deg=angles,
        centers_generated=generated,
        centers_rejected_coarse=sum(rejected.values()),
        rejection_breakdown=rejected,
    )
