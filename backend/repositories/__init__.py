"""Backend persistence repository interfaces and durable SQLite adapters."""
from backend.repositories.base import (
    AnalysisRepository,
    ArtifactRepository,
    DatasetRepository,
    HazardVersionRepository,
    JobRepository,
    ModelRepository,
    RevisionRepository,
)
from backend.repositories.sqlite_repos import (
    SQLiteAnalysisRepository,
    SQLiteArtifactRepository,
    SQLiteDatasetRepository,
    SQLiteHazardVersionRepository,
    SQLiteJobRepository,
    SQLiteModelRepository,
    SQLiteRevisionRepository,
)

__all__ = [
    "AnalysisRepository",
    "ArtifactRepository",
    "DatasetRepository",
    "HazardVersionRepository",
    "JobRepository",
    "ModelRepository",
    "RevisionRepository",
    "SQLiteAnalysisRepository",
    "SQLiteArtifactRepository",
    "SQLiteDatasetRepository",
    "SQLiteHazardVersionRepository",
    "SQLiteJobRepository",
    "SQLiteModelRepository",
    "SQLiteRevisionRepository",
]
