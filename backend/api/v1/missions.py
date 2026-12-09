"""Mission Compatibility & Six-Domain Scientific Evidence v1 endpoints (Task 10 + Stage 04E Authz)."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Query, status

from backend.api.dependencies import (
    AppContainer,
    authorize_analysis_access,
    get_container,
    require_mutation_access,
    require_read_access,
)
from backend.auth.permissions import require_minimum_role
from backend.core.security import validate_safe_identifier
from backend.schemas.analyses_api import MissionAssessResponse, MissionRequirementsInput
from backend.schemas.mission_api import (
    LandingOptimizeRequest,
    MissionComparisonRequest,
    MissionJobAcceptedResponse,
    MissionScenarioCreateRequest,
    RoverRouteRequest,
    SimulationRunRequest,
)

profiles_router = APIRouter(prefix="/v1/mission-profiles", tags=["Missions & Evidence"])
router = APIRouter(prefix="/v1/analyses/{analysis_id}", tags=["Missions & Evidence"])


@profiles_router.get("")
def list_mission_profiles(
    actor: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    return {"profiles": container.mission_service.list_profiles()}


@profiles_router.get("/{profile_id}")
def get_mission_profile(
    profile_id: str,
    actor: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(profile_id, label="profile_id")
    return container.mission_service.get_profile(profile_id)


@router.post("/missions/assess", response_model=MissionAssessResponse)
def assess_mission(
    analysis_id: str,
    body: MissionRequirementsInput,
    actor: dict = Depends(require_mutation_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    require_minimum_role(actor, "RESEARCHER", action="assess_mission")
    authorize_analysis_access(analysis_id, actor, container, minimum_role="RESEARCHER")
    return container.analysis_service.assess_mission(analysis_id, body.model_dump())


@router.get("/missions/compatibility")
def get_mission_compatibility(
    analysis_id: str,
    actor: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    authorize_analysis_access(analysis_id, actor, container, minimum_role="VIEWER")
    return container.analysis_service.get_manifest_section(analysis_id, "mission_compatibility")


@router.get("/evidence")
def get_evidence_dashboard(
    analysis_id: str,
    actor: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    authorize_analysis_access(analysis_id, actor, container, minimum_role="VIEWER")
    return container.analysis_service.get_manifest_section(analysis_id, "evidence")


@router.get("/uncertainty")
def get_uncertainty_section(
    analysis_id: str,
    actor: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    authorize_analysis_access(analysis_id, actor, container, minimum_role="VIEWER")
    return container.analysis_service.get_manifest_section(analysis_id, "uncertainty")


@router.get("/photometry")
def get_photometry_section(
    analysis_id: str,
    actor: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    authorize_analysis_access(analysis_id, actor, container, minimum_role="VIEWER")
    return container.analysis_service.get_manifest_section(analysis_id, "photometry")


@router.get("/population")
def get_population_section(
    analysis_id: str,
    actor: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    authorize_analysis_access(analysis_id, actor, container, minimum_role="VIEWER")
    return container.analysis_service.get_manifest_section(analysis_id, "population")


@router.post("/landing", response_model=MissionJobAcceptedResponse, status_code=status.HTTP_202_ACCEPTED)
def submit_landing_optimization(
    analysis_id: str,
    body: LandingOptimizeRequest,
    actor: dict = Depends(require_mutation_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    require_minimum_role(actor, "RESEARCHER", action="optimize_landing")
    authorize_analysis_access(analysis_id, actor, container, minimum_role="RESEARCHER")
    return container.mission_service.submit_landing_job(analysis_id, body.model_dump())


@router.get("/landing")
def list_landing_results(
    analysis_id: str,
    limit: int = Query(25, ge=1, le=100),
    actor: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    authorize_analysis_access(analysis_id, actor, container, minimum_role="VIEWER")
    return container.mission_service.list_results(analysis_id, "LANDING", limit=limit)


@router.get("/landing/{result_id}")
def get_landing_result_detail(
    analysis_id: str,
    result_id: str,
    actor: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    validate_safe_identifier(result_id, label="result_id")
    authorize_analysis_access(analysis_id, actor, container, minimum_role="VIEWER")
    return container.mission_service.get_result_payload(analysis_id, result_id, expected_kind="LANDING")


@router.post("/rover", response_model=MissionJobAcceptedResponse, status_code=status.HTTP_202_ACCEPTED)
def submit_rover_route(
    analysis_id: str,
    body: RoverRouteRequest,
    actor: dict = Depends(require_mutation_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    require_minimum_role(actor, "RESEARCHER", action="plan_rover_route")
    authorize_analysis_access(analysis_id, actor, container, minimum_role="RESEARCHER")
    return container.mission_service.submit_rover_job(analysis_id, body.model_dump())


@router.get("/rover")
def list_rover_results(
    analysis_id: str,
    limit: int = Query(25, ge=1, le=100),
    actor: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    authorize_analysis_access(analysis_id, actor, container, minimum_role="VIEWER")
    return container.mission_service.list_results(analysis_id, "ROVER", limit=limit)


@router.get("/rover/{result_id}")
def get_rover_result_detail(
    analysis_id: str,
    result_id: str,
    actor: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    validate_safe_identifier(result_id, label="result_id")
    authorize_analysis_access(analysis_id, actor, container, minimum_role="VIEWER")
    return container.mission_service.get_result_payload(analysis_id, result_id, expected_kind="ROVER")


# ---------------- Stage 06D & 06E: Simulations, Scenarios & Paired Comparisons ----------------


@router.post("/simulations", response_model=MissionJobAcceptedResponse, status_code=status.HTTP_202_ACCEPTED)
def submit_simulation(
    analysis_id: str,
    body: SimulationRunRequest,
    actor: dict = Depends(require_mutation_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    require_minimum_role(actor, "RESEARCHER", action="simulate_touchdown")
    authorize_analysis_access(analysis_id, actor, container, minimum_role="RESEARCHER")
    return container.mission_service.submit_simulation_job(analysis_id, body.model_dump())


@router.get("/simulations")
def list_simulations(
    analysis_id: str,
    limit: int = Query(25, ge=1, le=100),
    actor: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    authorize_analysis_access(analysis_id, actor, container, minimum_role="VIEWER")
    return container.mission_service.list_sim_or_cmp_results(analysis_id, "SIMULATION", limit=limit)


@router.get("/simulations/{result_id}")
def get_simulation_detail(
    analysis_id: str,
    result_id: str,
    actor: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    validate_safe_identifier(result_id, label="result_id")
    authorize_analysis_access(analysis_id, actor, container, minimum_role="VIEWER")
    return container.mission_service.get_sim_or_cmp_payload(analysis_id, result_id, expected_kind="SIMULATION")


@router.post("/scenarios", status_code=status.HTTP_201_CREATED)
def create_scenario(
    analysis_id: str,
    body: MissionScenarioCreateRequest,
    actor: dict = Depends(require_mutation_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    require_minimum_role(actor, "RESEARCHER", action="create_mission_scenario")
    authorize_analysis_access(analysis_id, actor, container, minimum_role="RESEARCHER")
    return container.mission_service.create_scenario(analysis_id, body.model_dump())


@router.get("/scenarios")
def list_scenarios(
    analysis_id: str,
    limit: int = Query(50, ge=1, le=100),
    actor: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    authorize_analysis_access(analysis_id, actor, container, minimum_role="VIEWER")
    return container.mission_service.list_scenarios(analysis_id, limit=limit)


@router.post("/comparisons", response_model=MissionJobAcceptedResponse, status_code=status.HTTP_202_ACCEPTED)
def submit_comparison(
    analysis_id: str,
    body: MissionComparisonRequest,
    actor: dict = Depends(require_mutation_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    require_minimum_role(actor, "RESEARCHER", action="compare_mission_scenarios")
    authorize_analysis_access(analysis_id, actor, container, minimum_role="RESEARCHER")
    return container.mission_service.submit_comparison_job(analysis_id, body.model_dump())


@router.get("/comparisons")
def list_comparisons(
    analysis_id: str,
    limit: int = Query(25, ge=1, le=100),
    actor: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    authorize_analysis_access(analysis_id, actor, container, minimum_role="VIEWER")
    return container.mission_service.list_sim_or_cmp_results(analysis_id, "COMPARISON", limit=limit)


@router.get("/comparisons/{result_id}")
def get_comparison_detail(
    analysis_id: str,
    result_id: str,
    actor: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    validate_safe_identifier(result_id, label="result_id")
    authorize_analysis_access(analysis_id, actor, container, minimum_role="VIEWER")
    return container.mission_service.get_sim_or_cmp_payload(analysis_id, result_id, expected_kind="COMPARISON")
