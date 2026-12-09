"""Dynamic Hazard Inspection & Recalculation v1 endpoints (Task 09 + Stage 04E Authz)."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from fastapi.responses import JSONResponse

from backend.api.dependencies import (
    AppContainer,
    authorize_analysis_access,
    get_container,
    require_mutation_access,
    require_read_access,
)
from backend.auth.permissions import require_minimum_role
from backend.core.security import validate_safe_identifier
from backend.schemas.analyses_api import (
    HazardConfigurationInput,
    HazardRecalculateResponse,
    HazardSummaryResponse,
)

router = APIRouter(prefix="/v1/analyses/{analysis_id}/hazards", tags=["Hazards"])


@router.get("", response_model=HazardSummaryResponse)
@router.get("/summary", response_model=HazardSummaryResponse)
def get_hazard_summary(
    analysis_id: str,
    actor: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    authorize_analysis_access(analysis_id, actor, container, minimum_role="VIEWER")
    return container.analysis_service.get_hazards_summary(analysis_id)


@router.get("/inspect")
def inspect_hazard_cell(
    analysis_id: str,
    row: int | None = Query(default=None, ge=0),
    col: int | None = Query(default=None, ge=0),
    lon_deg: float | None = Query(default=None),
    lat_deg: float | None = Query(default=None),
    actor: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    authorize_analysis_access(analysis_id, actor, container, minimum_role="VIEWER")
    return container.analysis_service.inspect_hazard_cell(
        analysis_id,
        row=row,
        col=col,
        lon_deg=lon_deg,
        lat_deg=lat_deg,
    )


@router.post("/recalculate", response_model=HazardRecalculateResponse)
def recalculate_hazards(
    analysis_id: str,
    body: HazardConfigurationInput,
    actor: dict = Depends(require_mutation_access),
    container: AppContainer = Depends(get_container),
) -> JSONResponse:
    validate_safe_identifier(analysis_id, label="analysis_id")
    require_minimum_role(actor, "RESEARCHER", action="recalculate_hazards")
    authorize_analysis_access(analysis_id, actor, container, minimum_role="RESEARCHER")
    payload, code = container.analysis_service.recalculate_hazards(analysis_id, body.model_dump())
    return JSONResponse(status_code=code, content=payload)
