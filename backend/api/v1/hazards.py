"""Dynamic Hazard Inspection & Recalculation v1 endpoints (Task 09)."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from fastapi.responses import JSONResponse

from backend.api.dependencies import (
    AppContainer,
    get_container,
    require_mutation_access,
    require_read_access,
)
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
    _: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    return container.analysis_service.get_hazards_summary(analysis_id)


@router.get("/inspect")
def inspect_hazard_cell(
    analysis_id: str,
    row: int | None = Query(default=None, ge=0),
    col: int | None = Query(default=None, ge=0),
    lon_deg: float | None = Query(default=None),
    lat_deg: float | None = Query(default=None),
    _: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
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
    _: dict = Depends(require_mutation_access),
    container: AppContainer = Depends(get_container),
) -> JSONResponse:
    validate_safe_identifier(analysis_id, label="analysis_id")
    payload, code = container.analysis_service.recalculate_hazards(analysis_id, body.model_dump())
    return JSONResponse(status_code=code, content=payload)
