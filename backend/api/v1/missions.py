"""Mission Compatibility & Six-Domain Scientific Evidence v1 endpoints (Task 10 + Stage 04E Authz)."""
from __future__ import annotations

from fastapi import APIRouter, Depends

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

router = APIRouter(prefix="/v1/analyses/{analysis_id}", tags=["Missions & Evidence"])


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
