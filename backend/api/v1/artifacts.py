"""Artifacts, Raster Layers & Verified Export Bundle v1 endpoints (Task 16)."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse

from backend.api.dependencies import (
    AppContainer,
    get_container,
    require_mutation_access,
    require_read_access,
)
from backend.core.security import validate_safe_identifier
from backend.schemas.artifacts_api import ArtifactMetadataResponse, ExportCreateRequest

router = APIRouter(prefix="/v1", tags=["Artifacts & Exports"])


@router.get("/analyses/{analysis_id}/layers", response_model=list[ArtifactMetadataResponse])
def list_analysis_layers(
    analysis_id: str,
    _: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> list[dict]:
    validate_safe_identifier(analysis_id, label="analysis_id")
    container.analysis_service.get_analysis_status(analysis_id)
    all_arts = container.artifact_service.list_artifacts(analysis_id)
    return [a for a in all_arts if "raster" in a["kind"]]


@router.get("/analyses/{analysis_id}/artifacts", response_model=list[ArtifactMetadataResponse])
def list_analysis_artifacts(
    analysis_id: str,
    kind: str | None = Query(default=None),
    _: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> list[dict]:
    validate_safe_identifier(analysis_id, label="analysis_id")
    container.analysis_service.get_analysis_status(analysis_id)
    return container.artifact_service.list_artifacts(analysis_id, kind=kind)


@router.get("/artifacts/{artifact_id}")
def download_artifact(
    artifact_id: str,
    # Protected under baseline artifact access policy (token in token mode; loopback-only in local_demo)
    _: dict = Depends(require_mutation_access),
    container: AppContainer = Depends(get_container),
) -> FileResponse:
    validate_safe_identifier(artifact_id, label="artifact_id")
    meta, file_path = container.artifact_service.get_artifact_for_download(artifact_id)
    return FileResponse(
        path=file_path,
        media_type=meta["media_type"],
        filename=file_path.name,
        headers={"X-Lunaris-Sha256": meta["sha256"]},
    )


@router.post("/analyses/{analysis_id}/exports", status_code=status.HTTP_202_ACCEPTED)
def create_analysis_export(
    analysis_id: str,
    body: ExportCreateRequest,
    _: dict = Depends(require_mutation_access),
    container: AppContainer = Depends(get_container),
) -> dict:
    validate_safe_identifier(analysis_id, label="analysis_id")
    return container.analysis_service.request_export(analysis_id, body.model_dump())


@router.get("/analyses/{analysis_id}/exports")
def get_analysis_exports(
    analysis_id: str,
    download_zip: bool = Query(default=False),
    _: dict = Depends(require_read_access),
    container: AppContainer = Depends(get_container),
) -> object:
    validate_safe_identifier(analysis_id, label="analysis_id")
    container.analysis_service.get_analysis_status(analysis_id)
    arts = container.artifact_service.list_artifacts(analysis_id)
    zips = [a for a in arts if a["kind"] == "export_zip"]
    exports = [a for a in arts if a["kind"].startswith("export_")]
    if download_zip:
        if not zips:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No export ZIP bundle has been generated yet; POST /v1/analyses/{id}/exports first.",
            )
        meta, fpath = container.artifact_service.get_artifact_for_download(zips[0]["artifact_id"])
        return FileResponse(
            path=fpath,
            media_type="application/zip",
            filename="LUNARIS_ANALYSIS.zip",
            headers={"X-Lunaris-Sha256": meta["sha256"]},
        )
    return {
        "analysis_id": analysis_id,
        "zip_available": len(zips) > 0,
        "latest_zip": zips[0] if zips else None,
        "export_artifact_count": len(exports),
        "artifacts": exports,
    }
