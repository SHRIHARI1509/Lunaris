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
    MissionJobAcceptedResponse,
    RoverRouteRequest,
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
