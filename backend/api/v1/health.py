"""Root, health & multi-subsystem readiness endpoints (Task 03)."""
from __future__ import annotations

from fastapi import APIRouter, Depends

from backend.api.dependencies import AppContainer, get_container
from backend.schemas.common import HealthResponse, ReadinessResponse, RootInfoResponse, SubsystemReadiness
from science.geospatial.geo_bridge import call_geo_bridge

router = APIRouter(tags=["Health & Readiness"])


@router.get("/", response_model=RootInfoResponse)
def root_info(container: AppContainer = Depends(get_container)) -> RootInfoResponse:
    s = container.settings
    return RootInfoResponse(
        service=s.app_name,
        version=s.app_version,
        stage="04A+04B",
        environment=s.environment,
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
        scientific_release_approved=False,
    )


@router.get("/health", response_model=HealthResponse)
def health_check(container: AppContainer = Depends(get_container)) -> HealthResponse:
    s = container.settings
    return HealthResponse(
        status="ok",
        service=s.app_name,
        version=s.app_version,
        stage="04A+04B",
        g1_detector_passed=False,
        g2_scientific_release_passed=False,
    )


@router.get("/ready", response_model=ReadinessResponse)
def readiness_check(container: AppContainer = Depends(get_container)) -> ReadinessResponse:
    s = container.settings
    db_ok = container.db.ping()
    st_ok = container.storage.ping()
    worker_ok = (container.worker_service is not None and container.worker_service.is_alive) or (s.queue_backend == "redis")

    try:
        geo_ok = bool(call_geo_bridge("env_info", {}, repo_root=s.repo_root).ok)
        geo_detail = ".venv-geo rasterio/pyproj bridge reachable." if geo_ok else ".venv-geo bridge check failed."
    except Exception as exc:
        geo_ok = False
        geo_detail = f".venv-geo bridge unreachable: {type(exc).__name__}"

    models = container.model_service.list_models()
    exp_c = next((m for m in models if m["model_id"] == "lunaris-v3-exp-c-yolo26s-seg"), None)
    model_ok = bool(exp_c and exp_c["checkpoint_available"])
    model_detail = (
        f"Fallback EXP-C available ({exp_c['checkpoint_sha256'][:12]}...); G1 pending."
        if model_ok and exp_c and exp_c.get("checkpoint_sha256")
        else "Fallback EXP-C weights missing."
    )

    datasets = container.dataset_service.list_datasets()
    data_ok = any(d["dataset_id"] == "apollo17" for d in datasets)
    data_detail = f"{len(datasets)} dataset(s) registered (Apollo 17={'ready' if data_ok else 'missing'})."

    from backend.infrastructure.queue_adapter import RedisRQQueueAdapter
    redis_probe = RedisRQQueueAdapter(redis_url=s.redis_url, queue_name=s.redis_queue_name)
    redis_ok, redis_detail = redis_probe.is_available()

    overall_ready = bool(db_ok and st_ok and worker_ok and geo_ok and model_ok and data_ok)
    return ReadinessResponse(
        ready=overall_ready,
        api_service=SubsystemReadiness(available=True, detail="FastAPI transport active."),
        science_worker=SubsystemReadiness(available=worker_ok, detail=f"queue_backend={s.queue_backend}"),
        geo_bridge=SubsystemReadiness(available=geo_ok, detail=geo_detail),
        model_artifacts=SubsystemReadiness(available=model_ok, detail=model_detail),
        scientific_data=SubsystemReadiness(available=data_ok, detail=data_detail),
        persistence_and_storage=SubsystemReadiness(available=bool(db_ok and st_ok), detail=f"SQLite={db_ok}, Storage={st_ok}"),
        optional_redis_queue=SubsystemReadiness(available=redis_ok, detail=redis_detail),
        g1_detector_passed=False,
        g2_scientific_release_passed=False,
    )
