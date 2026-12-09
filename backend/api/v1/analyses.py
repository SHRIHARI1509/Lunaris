"""Analysis Lifecycle v1 endpoints (Task 07)."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Query, status

from backend.api.dependencies import (
    AppContainer,
    get_container,
    require_mutation_access,
    require_read_access,
)
from backend.auth.permissions import authorize_project_resource, require_minimum_role
from backend.core.security import validate_safe_identifier
from backend.schemas.analyses_api import (
    AnalysisAcceptedResponse,
    AnalysisCreateRequest,
    AnalysisDetailResponse,
    AnalysisStatusResponse,
    AnalysisSummaryItem,
)
from backend.schemas.jobs_api import JobCancelResponse

router = APIRouter(prefix="/v1/analyses", tags=["Analyses"])


@router.post("", response_model=AnalysisAcceptedResponse, status_code=status.HTTP_202_ACCEPTED)
def create_analysis(
    body: AnalysisCreateRequest,
    actor: dict = Depends(require_mutation_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    require_minimum_role(actor, "RESEARCHER", action="create_analysis")
    accepted, _ = container.analysis_service.submit_analysis(body.model_dump())
    return accepted


@router.get("", response_model=list[AnalysisSummaryItem])
def list_analyses(
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    _: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> list[dict]:
    return container.analysis_service.list_analyses(limit=limit, offset=offset)


@router.get("/{analysis_id}", response_model=AnalysisDetailResponse)
def get_analysis(
    analysis_id: str,
    actor: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    raw = container.analysis_repo.get(analysis_id)
    if raw is not None:
        authorize_project_resource(
            actor,
            resource_project_id=raw.get("project_id"),
            resource_owner_id=raw.get("owner_user_id"),
            minimum_role="VIEWER",
            is_public_demo=bool(raw.get("is_demonstration", False)),
        )
    return container.analysis_service.get_analysis_detail(analysis_id)


@router.get("/{analysis_id}/status", response_model=AnalysisStatusResponse)
def get_analysis_status(
    analysis_id: str,
    _: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    return container.analysis_service.get_analysis_status(analysis_id)


@router.get("/{analysis_id}/capabilities")
def get_analysis_capabilities(
    analysis_id: str,
    _: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    return container.analysis_service.get_capabilities(analysis_id)


@router.post("/{analysis_id}/cancel", response_model=JobCancelResponse)
def cancel_analysis(
    analysis_id: str,
    _: dict = Depends(require_mutation_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    return container.analysis_service.cancel_analysis(analysis_id)
