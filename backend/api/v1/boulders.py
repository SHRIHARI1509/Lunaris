"""Boulder Catalogue & Spatial Vector v1 endpoints (Task 08)."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status

from backend.api.dependencies import AppContainer, get_container, require_read_access
from backend.core.security import validate_safe_identifier
from backend.schemas.analyses_api import BoulderListResponse

router = APIRouter(prefix="/v1/analyses/{analysis_id}/boulders", tags=["Boulders"])


@router.get("", response_model=BoulderListResponse)
def list_boulders(
    analysis_id: str,
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
    sort_by: str = Query("boulder_id"),
    sort_dir: str = Query("asc"),
    min_confidence: float | None = Query(default=None, ge=0.0, le=1.0),
    min_diameter_m: float | None = Query(default=None, gt=0.0),
    max_diameter_m: float | None = Query(default=None, gt=0.0),
    diameter_metric: str = Query("equivalent_diameter_m"),
    quality_flag: str | None = Query(default=None),
    review_status: str | None = Query(default=None),
    bbox_px: str | None = Query(default=None, description="Comma-separated x1,y1,x2,y2 pixel bounding box"),
    _: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    bbox_tuple = None
    if bbox_px:
        parts = bbox_px.split(",")
        if len(parts) != 4:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="bbox_px must be x1,y1,x2,y2.")
        bbox_tuple = tuple(float(p) for p in parts)  # type: ignore[assignment]
    return container.analysis_service.query_boulders(
        analysis_id,
        limit=limit,
        offset=offset,
        sort_by=sort_by,
        sort_dir=sort_dir,
        min_confidence=min_confidence,
        min_diameter_m=min_diameter_m,
        max_diameter_m=max_diameter_m,
        diameter_metric=diameter_metric,
        quality_flag=quality_flag,
        review_status=review_status,
        bbox_px=bbox_tuple,
    )


@router.get("/statistics")
def get_boulder_statistics(
    analysis_id: str,
    _: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    return container.analysis_service.get_boulder_statistics(analysis_id)


@router.get("/spatial")
def get_boulder_spatial(
    analysis_id: str,
    _: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    return container.analysis_service.get_boulder_spatial(analysis_id)


@router.get("/{boulder_id}")
def get_boulder_detail(
    analysis_id: str,
    boulder_id: str,
    _: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    validate_safe_identifier(boulder_id, label="boulder_id")
    return container.analysis_service.get_boulder_detail(analysis_id, boulder_id)
