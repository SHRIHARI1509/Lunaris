"""Abstract repository interfaces compatible with Stage 04C PostgreSQL/PostGIS migration (Task 12)."""
from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any


class DatasetRepository(ABC):
    @abstractmethod
    def upsert(self, record: dict[str, Any]) -> None: ...
    @abstractmethod
    def get(self, dataset_id: str) -> dict[str, Any] | None: ...
    @abstractmethod
    def get_by_sha256(self, imagery_sha256: str) -> dict[str, Any] | None: ...
    @abstractmethod
    def list_all(self) -> list[dict[str, Any]]: ...


class ModelRepository(ABC):
    @abstractmethod
    def upsert(self, record: dict[str, Any]) -> None: ...
    @abstractmethod
    def get(self, model_id: str) -> dict[str, Any] | None: ...
    @abstractmethod
    def list_all(self) -> list[dict[str, Any]]: ...


class AnalysisRepository(ABC):
    @abstractmethod
    def create(self, record: dict[str, Any]) -> None: ...
    @abstractmethod
    def get(self, analysis_id: str) -> dict[str, Any] | None: ...
    @abstractmethod
    def get_by_idempotency_key(self, idempotency_key: str) -> dict[str, Any] | None: ...
    @abstractmethod
    def list_all(self, *, limit: int = 50, offset: int = 0) -> list[dict[str, Any]]: ...
    @abstractmethod
    def update_state(
        self,
        analysis_id: str,
        *,
        execution_state: str,
        active_revision_id: str | None = None,
        hazard_version: int | None = None,
        latest_job_id: str | None = None,
        baseline_snapshot_key: str | None = None,
        config_json: dict[str, Any] | None = None,
        manifest_json: dict[str, Any] | None = None,
        evidence_json: dict[str, Any] | None = None,
    ) -> None: ...


class RevisionRepository(ABC):
    @abstractmethod
    def save_revision(self, record: dict[str, Any]) -> None: ...
    @abstractmethod
    def list_for_analysis(self, analysis_id: str) -> list[dict[str, Any]]: ...
    @abstractmethod
    def get_revision(self, analysis_id: str, revision_id: str) -> dict[str, Any] | None: ...


class HazardVersionRepository(ABC):
    @abstractmethod
    def save_version(self, record: dict[str, Any]) -> None: ...
    @abstractmethod
    def get_latest(self, analysis_id: str) -> dict[str, Any] | None: ...
    @abstractmethod
    def list_versions(self, analysis_id: str) -> list[dict[str, Any]]: ...


class JobRepository(ABC):
    @abstractmethod
    def create(self, record: dict[str, Any]) -> None: ...
    @abstractmethod
    def get(self, job_id: str) -> dict[str, Any] | None: ...
    @abstractmethod
    def find_active_for_analysis(self, analysis_id: str, job_type: str) -> dict[str, Any] | None: ...
    @abstractmethod
    def update_progress(
        self,
        job_id: str,
        *,
        status: str,
        phase: str,
        progress_fraction: float,
        message: str | None = None,
        result_json: dict[str, Any] | None = None,
        error: str | None = None,
        increment_attempts: bool = False,
        heartbeat_only: bool = False,
    ) -> None: ...
    @abstractmethod
    def request_cancel(self, job_id: str) -> dict[str, Any] | None: ...
    @abstractmethod
    def mark_incomplete_running_failed_on_boot(self) -> int: ...
    @abstractmethod
    def list_events(self, job_id: str, *, after_seq: int = 0) -> list[dict[str, Any]]: ...


class ArtifactRepository(ABC):
    @abstractmethod
    def save(self, record: dict[str, Any]) -> None: ...
    @abstractmethod
    def get(self, artifact_id: str) -> dict[str, Any] | None: ...
    @abstractmethod
    def list_for_analysis(self, analysis_id: str, *, kind: str | None = None) -> list[dict[str, Any]]: ...
