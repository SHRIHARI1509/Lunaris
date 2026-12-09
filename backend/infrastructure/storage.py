"""Artifact & upload storage abstraction with atomic local FS + Cloudflare R2 stub (Task 16)."""
from __future__ import annotations

import hashlib
import os
import shutil
import tempfile
from abc import ABC, abstractmethod
from pathlib import Path

from backend.core.security import resolve_safe_child_path


class ArtifactStorageBackend(ABC):
    """Storage interface enabling zero-credential local runs & Stage 04C R2 integration."""

    @abstractmethod
    def put_bytes(self, storage_key: str, data: bytes) -> tuple[str, int]:
        """Persist bytes atomically under `storage_key`; return `(sha256, size_bytes)`."""

    @abstractmethod
    def copy_from_file(self, src_path: Path, storage_key: str) -> tuple[str, int]:
        """Copy local file atomically into managed storage."""

    @abstractmethod
    def read_bytes(self, storage_key: str) -> bytes:
        """Read full payload bytes from `storage_key`."""

    @abstractmethod
    def resolve_local_path(self, storage_key: str) -> Path:
        """Resolve local filesystem path inside managed store (raises if unsupported/missing)."""

    @abstractmethod
    def exists(self, storage_key: str) -> bool:
        """Return True if `storage_key` exists."""

    @abstractmethod
    def ping(self) -> bool:
        """Verify storage backend availability."""


class LocalArtifactStorage(ArtifactStorageBackend):
    """Atomic local filesystem storage strictly enforcing root boundary confinement."""

    def __init__(self, root_dir: str | Path) -> None:
        self._root = Path(root_dir).resolve()
        self._root.mkdir(parents=True, exist_ok=True)

    @property
    def root_dir(self) -> Path:
        return self._root

    def _safe_target(self, storage_key: str) -> Path:
        clean_key = storage_key.lstrip("/\\")
        return resolve_safe_child_path(self._root, clean_key)

    def put_bytes(self, storage_key: str, data: bytes) -> tuple[str, int]:
        target = self._safe_target(storage_key)
        target.parent.mkdir(parents=True, exist_ok=True)
        digest = hashlib.sha256(data).hexdigest()
        fd, tmp = tempfile.mkstemp(prefix=".lunaris_put_", dir=str(target.parent))
        try:
            with os.fdopen(fd, "wb") as f:
                f.write(data)
            os.replace(tmp, target)
        finally:
            if os.path.exists(tmp):
                os.remove(tmp)
        return digest, len(data)

    def copy_from_file(self, src_path: Path, storage_key: str) -> tuple[str, int]:
        target = self._safe_target(storage_key)
        target.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp = tempfile.mkstemp(prefix=".lunaris_cp_", dir=str(target.parent))
        os.close(fd)
        h = hashlib.sha256()
        size = 0
        try:
            with src_path.open("rb") as src, open(tmp, "wb") as dst:
                for chunk in iter(lambda: src.read(65536), b""):
                    h.update(chunk)
                    dst.write(chunk)
                    size += len(chunk)
            os.replace(tmp, target)
        finally:
            if os.path.exists(tmp):
                os.remove(tmp)
        return h.hexdigest(), size

    def read_bytes(self, storage_key: str) -> bytes:
        target = self._safe_target(storage_key)
        if not target.is_file():
            raise FileNotFoundError(f"Missing artifact in storage: {storage_key}")
        return target.read_bytes()

    def resolve_local_path(self, storage_key: str) -> Path:
        return self._safe_target(storage_key)

    def exists(self, storage_key: str) -> bool:
        return self._safe_target(storage_key).is_file()

    def ping(self) -> bool:
        return self._root.is_dir() and os.access(self._root, os.W_OK)


class R2StorageStub(ArtifactStorageBackend):
    """Cloudflare R2 S3-compatible interface placeholder (credentials deferred to Stage 04C)."""

    def _not_configured(self) -> RuntimeError:
        return RuntimeError(
            "Cloudflare R2 storage backend is a Stage 04C interface stub; "
            "configure LocalArtifactStorage for offline Stage 04A/04B operation."
        )

    def put_bytes(self, storage_key: str, data: bytes) -> tuple[str, int]:
        raise self._not_configured()

    def copy_from_file(self, src_path: Path, storage_key: str) -> tuple[str, int]:
        raise self._not_configured()

    def read_bytes(self, storage_key: str) -> bytes:
        raise self._not_configured()

    def resolve_local_path(self, storage_key: str) -> Path:
        raise self._not_configured()

    def exists(self, storage_key: str) -> bool:
        return False

    def ping(self) -> bool:
        return False
