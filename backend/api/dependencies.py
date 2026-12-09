"""FastAPI dependency injection container & caller security resolvers (Tasks 03 & 18)."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from fastapi import Request

from backend.core.config import BackendSettings
from backend.core.security import InMemoryRateLimiter, resolve_caller_identity
from backend.database import PostgresDatabase, apply_postgres_migrations, apply_sqlite_migrations
from backend.infrastructure import (
    ArtifactStorageBackend,
    JobQueueBackend,
    LocalArtifactStorage,
    LocalPersistentQueueAdapter,
    RedisRQQueueAdapter,
    SQLiteDatabase,
)
from backend.repositories import (
    AnalysisRepository,
    ArtifactRepository,
    BoulderSpatialRepository,
    DatasetRepository,
    HazardVersionRepository,
    JobRepository,
    ModelRepository,
    PostgresAnalysisRepository,
    PostgresArtifactRepository,
    PostgresBoulderSpatialRepository,
    PostgresDatasetRepository,
    PostgresHazardVersionRepository,
    PostgresJobRepository,
    PostgresModelRepository,
    PostgresProjectRepository,
    PostgresRevisionRepository,
    ProjectRepository,
    RevisionRepository,
    SQLiteAnalysisRepository,
    SQLiteArtifactRepository,
    SQLiteBoulderSpatialRepository,
    SQLiteDatasetRepository,
    SQLiteHazardVersionRepository,
    SQLiteJobRepository,
    SQLiteModelRepository,
    SQLiteProjectRepository,
    SQLiteRevisionRepository,
)
from backend.services import (
    AnalysisService,
    ArtifactService,
    DatasetService,
    JobService,
    ModelRegistryService,
    ScienceCoordinatorService,
    VisualizationService,
)
from backend.storage import ArtifactLifecycleManager, CloudflareR2Storage
from backend.workers import ScientificWorkerService, register_worker_context


@dataclass
class AppContainer:
    """Wires repository, storage, queue, science engine & services cleanly."""

    settings: BackendSettings
    db: Any
    storage: ArtifactStorageBackend
    lifecycle_manager: ArtifactLifecycleManager
    queue_adapter: JobQueueBackend
    worker_service: ScientificWorkerService | None
    rate_limiter: InMemoryRateLimiter
    project_repo: ProjectRepository
    dataset_repo: DatasetRepository
    model_repo: ModelRepository
    analysis_repo: AnalysisRepository
    revision_repo: RevisionRepository
    hazard_repo: HazardVersionRepository
    job_repo: JobRepository
    artifact_repo: ArtifactRepository
    boulder_spatial_repo: BoulderSpatialRepository
    model_service: ModelRegistryService
    dataset_service: DatasetService
    artifact_service: ArtifactService
    science_service: ScienceCoordinatorService
    job_service: JobService
    analysis_service: AnalysisService
    visualization_service: VisualizationService

    def shutdown(self) -> None:
        if self.worker_service is not None:
            self.worker_service.shutdown(wait=True)
        self.db.close()


def build_app_container(
    settings: BackendSettings | None = None,
    *,
    start_worker: bool = True,
) -> AppContainer:
    cfg = settings or BackendSettings()

    if cfg.storage_backend == "r2":
        assert cfg.r2_endpoint_url and cfg.r2_access_key_id and cfg.r2_secret_access_key and cfg.r2_bucket
        storage: ArtifactStorageBackend = CloudflareR2Storage(
            endpoint_url=cfg.r2_endpoint_url,
            access_key_id=cfg.r2_access_key_id,
            secret_access_key=cfg.r2_secret_access_key,
            bucket=cfg.r2_bucket,
            region=cfg.r2_region,
            presign_ttl_sec=cfg.r2_presign_ttl_sec,
            local_cache_dir=cfg.runtime_data_dir,
        )
    else:
        assert cfg.artifact_storage_dir is not None
        storage = LocalArtifactStorage(cfg.artifact_storage_dir)
    lifecycle = ArtifactLifecycleManager(storage)
    rate_limiter = InMemoryRateLimiter(max_per_min=cfg.rate_limit_requests_per_min)

    if cfg.database_backend == "postgres":
        assert cfg.database_url
        db: Any = PostgresDatabase(cfg.database_url)
        apply_postgres_migrations(db)
        project_repo: ProjectRepository = PostgresProjectRepository(db)
        dataset_repo: DatasetRepository = PostgresDatasetRepository(db)
        model_repo: ModelRepository = PostgresModelRepository(db)
        analysis_repo: AnalysisRepository = PostgresAnalysisRepository(db)
        revision_repo: RevisionRepository = PostgresRevisionRepository(db)
        hazard_repo: HazardVersionRepository = PostgresHazardVersionRepository(db)
        job_repo: JobRepository = PostgresJobRepository(db)
        artifact_repo: ArtifactRepository = PostgresArtifactRepository(db)
        boulder_spatial_repo: BoulderSpatialRepository = PostgresBoulderSpatialRepository(db)
    else:
        assert cfg.sqlite_db_path is not None
        db = SQLiteDatabase(cfg.sqlite_db_path)
        apply_sqlite_migrations(db)
        project_repo = SQLiteProjectRepository(db)
        dataset_repo = SQLiteDatasetRepository(db)
        model_repo = SQLiteModelRepository(db)
        analysis_repo = SQLiteAnalysisRepository(db)
        revision_repo = SQLiteRevisionRepository(db)
        hazard_repo = SQLiteHazardVersionRepository(db)
        job_repo = SQLiteJobRepository(db)
        artifact_repo = SQLiteArtifactRepository(db)
        boulder_spatial_repo = SQLiteBoulderSpatialRepository(db)

    model_svc = ModelRegistryService(settings=cfg, model_repo=model_repo)
    dataset_svc = DatasetService(settings=cfg, dataset_repo=dataset_repo, storage=storage)
    artifact_svc = ArtifactService(settings=cfg, artifact_repo=artifact_repo, storage=storage)
    science_svc = ScienceCoordinatorService(
        settings=cfg,
        analysis_repo=analysis_repo,
        revision_repo=revision_repo,
        hazard_repo=hazard_repo,
        dataset_service=dataset_svc,
        model_service=model_svc,
        artifact_service=artifact_svc,
        storage=storage,
        boulder_spatial_repo=boulder_spatial_repo,
    )

    worker_svc: ScientificWorkerService | None = None
    if start_worker:
        worker_svc = ScientificWorkerService(settings=cfg, job_repo=job_repo)

    if cfg.queue_backend == "redis":
        queue_adapter: JobQueueBackend = RedisRQQueueAdapter(
            redis_url=cfg.redis_url,
            queue_name=cfg.redis_queue_name,
        )
    else:
        assert worker_svc is not None, "Local queue backend requires start_worker=True."
        queue_adapter = LocalPersistentQueueAdapter(worker_svc.submit_local)

    job_svc = JobService(settings=cfg, job_repo=job_repo, queue_adapter=queue_adapter)
    analysis_svc = AnalysisService(
        settings=cfg,
        analysis_repo=analysis_repo,
        revision_repo=revision_repo,
        hazard_repo=hazard_repo,
        dataset_service=dataset_svc,
        model_service=model_svc,
        science_service=science_svc,
        job_service=job_svc,
        artifact_service=artifact_svc,
    )
    vis_svc = VisualizationService(
        settings=cfg,
        science_service=science_svc,
        analysis_service=analysis_svc,
        artifact_service=artifact_svc,
        storage=storage,
    )

    container = AppContainer(
        settings=cfg,
        db=db,
        storage=storage,
        lifecycle_manager=lifecycle,
        queue_adapter=queue_adapter,
        worker_service=worker_svc,
        rate_limiter=rate_limiter,
        project_repo=project_repo,
        dataset_repo=dataset_repo,
        model_repo=model_repo,
        analysis_repo=analysis_repo,
        revision_repo=revision_repo,
        hazard_repo=hazard_repo,
        job_repo=job_repo,
        artifact_repo=artifact_repo,
        boulder_spatial_repo=boulder_spatial_repo,
        model_service=model_svc,
        dataset_service=dataset_svc,
        artifact_service=artifact_svc,
        science_service=science_svc,
        job_service=job_svc,
        analysis_service=analysis_svc,
        visualization_service=vis_svc,
    )
    register_worker_context(container)
    return container


def get_container(request: Request) -> AppContainer:
    return request.app.state.container


def require_read_access(request: Request) -> dict[str, Any]:
    container = get_container(request)
    client_host = request.client.host if request.client else "unknown"
    container.rate_limiter.check(client_host)
    return resolve_caller_identity(
        request,
        container.settings,
        require_mutation_access=False,
        membership_lookup=container.project_repo.get_user_memberships,
    )


def require_mutation_access(request: Request) -> dict[str, Any]:
    container = get_container(request)
    client_host = request.client.host if request.client else "unknown"
    container.rate_limiter.check(client_host)
    return resolve_caller_identity(
        request,
        container.settings,
        require_mutation_access=True,
        membership_lookup=container.project_repo.get_user_memberships,
    )
