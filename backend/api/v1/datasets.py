"""Dataset & Imagery v1 endpoints (Task 06)."""
from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status

from backend.api.dependencies import (
    AppContainer,
    get_container,
    require_mutation_access,
    require_read_access,
)
from backend.auth.permissions import authorize_project_resource, require_minimum_role
from backend.core.security import validate_safe_identifier
from backend.schemas.datasets_api import (
    DatasetMetadataResponse,
    DatasetSummaryResponse,
    DatasetUploadResponse,
)

router = APIRouter(prefix="/v1/datasets", tags=["Datasets"])


@router.get("", response_model=list[DatasetSummaryResponse])
def list_datasets(
    _: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> list[dict]:
    return container.dataset_service.list_datasets()


@router.get("/{dataset_id}", response_model=DatasetSummaryResponse)
def get_dataset(
    dataset_id: str,
    actor: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(dataset_id, label="dataset_id")
    raw = container.dataset_repo.get(dataset_id)
    if raw is not None:
        authorize_project_resource(
            actor,
            resource_project_id=raw.get("project_id"),
            resource_owner_id=raw.get("owner_user_id"),
            minimum_role="VIEWER",
            is_public_demo=(dataset_id == "apollo17"),
        )
    return container.dataset_service.get_dataset(dataset_id)


@router.get("/{dataset_id}/metadata", response_model=DatasetMetadataResponse)
def get_dataset_metadata(
    dataset_id: str,
    actor: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(dataset_id, label="dataset_id")
    raw = container.dataset_repo.get(dataset_id)
    if raw is not None:
        authorize_project_resource(
            actor,
            resource_project_id=raw.get("project_id"),
            resource_owner_id=raw.get("owner_user_id"),
            minimum_role="VIEWER",
            is_public_demo=(dataset_id == "apollo17"),
        )
    return container.dataset_service.get_dataset_metadata(dataset_id)


@router.get("/{dataset_id}/preview")
def get_dataset_preview(
    dataset_id: str,
    max_dim: int = 512,
    _: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> Response:
    validate_safe_identifier(dataset_id, label="dataset_id")
    clamped = max(64, min(1024, int(max_dim)))
    png_bytes = container.dataset_service.get_preview_png(dataset_id, max_dim=clamped)
    return Response(content=png_bytes, media_type="image/png")


@router.post("/upload", response_model=DatasetUploadResponse, status_code=status.HTTP_201_CREATED)
async def upload_dataset(
    file: UploadFile = File(...),
    dataset_name: str | None = Form(default=None),
    assumed_gsd_m_per_px: float | None = Form(default=None),
    actor: dict = Depends(require_mutation_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    require_minimum_role(actor, "RESEARCHER", action="upload_dataset")
    limit = container.settings.max_upload_bytes
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await file.read(1024 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > limit:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"Upload exceeds maximum allowed size ({limit} bytes).",
            )
        chunks.append(chunk)

    return container.dataset_service.upload_imagery(
        filename=file.filename or "upload.bin",
        content_bytes=b"".join(chunks),
        dataset_name=dataset_name,
        assumed_gsd_m_per_px=assumed_gsd_m_per_px,
    )
