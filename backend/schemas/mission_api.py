"""Strict API v1 schemas for Stage 06A/06B/06C Landing, Footprint & Rover Missions (Task 22)."""
from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class LandingFootInput(BaseModel):
    foot_id: str = Field(..., min_length=1, max_length=64)
    offset_x_m: float
    offset_y_m: float
    shape: Literal["circle", "rectangle"] = "circle"
    radius_m: float = Field(0.25, gt=0.0, le=20.0)
    width_m: float = Field(0.4, gt=0.0, le=20.0)
    length_m: float = Field(0.4, gt=0.0, le=20.0)


class SpacecraftProfileInput(BaseModel):
    profile_id: str = Field("custom_lander", min_length=1, max_length=64)
    display_name: str = Field("Custom Lander (Illustrative)", min_length=1, max_length=128)
    body_shape: Literal["rectangle", "circle", "polygon"] = "rectangle"
    body_width_m: float = Field(4.0, gt=0.0, le=100.0)
    body_length_m: float = Field(4.0, gt=0.0, le=100.0)
    body_polygon_local_m: list[list[float]] | None = None
    landing_feet: list[LandingFootInput] | None = None
    horizontal_clearance_margin_m: float = Field(1.0, ge=0.0, le=50.0)
    max_slope_deg: float = Field(10.0, gt=0.0, le=60.0)
    max_roughness_m: float | None = Field(1.0, gt=0.0, le=20.0)
    min_hazardous_obstacle_m: float = Field(2.0, gt=0.05, le=50.0)
    min_observation_coverage_fraction: float = Field(0.95, gt=0.0, le=1.0)
    require_clear_visibility: bool = True
    require_terrain_evidence: bool = True
    require_vertical_clearance_evidence: bool = False
    require_g1_validated_detector: bool = True
    max_mapped_exposure_fraction: float = Field(0.0, ge=0.0, le=1.0)
    max_unknown_exposure_fraction: float = Field(0.0, ge=0.0, le=1.0)
    position_sigma_m: float = Field(2.0, ge=0.0, le=50.0)
    orientation_sigma_deg: float = Field(5.0, ge=0.0, le=180.0)


class LandingSearchSettingsInput(BaseModel):
    position_step_m: float = Field(2.0, ge=0.5, le=20.0)
    orientation_step_deg: float = Field(15.0, ge=1.0, le=90.0)
    refinement_position_step_m: float = Field(0.5, ge=0.25, le=5.0)
    refinement_orientation_step_deg: float = Field(5.0, ge=1.0, le=45.0)
    top_k: int = Field(5, ge=1, le=25)
    min_separation_m: float = Field(6.0, ge=1.0, le=100.0)
    max_exact_checks: int = Field(2400, ge=50, le=10000)


class LandingOptimizeRequest(BaseModel):
    profile_id: str | None = "standard_lander_4m"
    custom_profile: SpacecraftProfileInput | None = None
    search_settings: LandingSearchSettingsInput = Field(default_factory=LandingSearchSettingsInput)
    screening_mode: Literal["strict_scientific", "exploratory_mapped_only"] = "strict_scientific"
    force_recompute: bool = False


class RoverProfileInput(BaseModel):
    profile_id: str = Field("custom_rover", min_length=1, max_length=64)
    display_name: str = Field("Custom Surface Rover (Illustrative)", min_length=1, max_length=128)
    rover_width_m: float = Field(1.2, gt=0.05, le=20.0)
    rover_length_m: float = Field(1.8, gt=0.05, le=20.0)
    horizontal_clearance_m: float = Field(0.5, ge=0.0, le=20.0)
    min_hazardous_obstacle_m: float = Field(2.0, gt=0.05, le=50.0)
    max_slope_deg: float = Field(12.0, gt=0.5, le=45.0)
    max_roughness_m: float | None = Field(1.2, gt=0.05, le=20.0)
    require_terrain_evidence: bool = True
    require_g1_validated_detector: bool = True
    unknown_terrain_policy: Literal["BLOCKED", "PENALIZED_EXPLORATORY"] = "BLOCKED"
    connectivity: Literal[4, 8] = 8
    slope_penalty_weight: float = Field(0.08, ge=0.0, le=10.0)
    roughness_penalty_weight: float = Field(0.25, ge=0.0, le=10.0)
    obstacle_proximity_penalty_weight: float = Field(0.40, ge=0.0, le=10.0)
    allow_segment_smoothing: bool = True


class CoordinatePointInput(BaseModel):
    x_m: float | None = None
    y_m: float | None = None
    px: float | None = None
    py: float | None = None
    lon_deg: float | None = None
    lat_deg: float | None = None


class RoverRouteRequest(BaseModel):
    profile_id: str | None = "standard_rover_illustrative"
    custom_profile: RoverProfileInput | None = None
    start: CoordinatePointInput
    destination: CoordinatePointInput
    allow_exploratory_mapped_only: bool = False
    force_recompute: bool = False


class MissionJobAcceptedResponse(BaseModel):
    analysis_id: str
    job_id: str
    mission_kind: Literal["LANDING", "ROVER"]
    status: str
    job_url: str
    results_url: str


class MissionResultSummaryItem(BaseModel):
    result_id: str
    analysis_id: str
    mission_kind: Literal["LANDING", "ROVER"]
    profile_id: str
    revision_id: str
    hazard_version: int
    mission_cache_key: str
    status: str
    job_id: str | None = None
    summary: dict[str, Any]
    result_sha256: str
    created_utc: str
