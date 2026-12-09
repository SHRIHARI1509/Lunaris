"""Persistent MissionResultRepository for Stage 06A/06B/06C (SQLite & PostgreSQL)."""
from __future__ import annotations

import json
from abc import ABC, abstractmethod
from datetime import datetime, timezone
from typing import Any


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _jdump(val: Any) -> str:
    return json.dumps(val, separators=(",", ":"), allow_nan=False)


class MissionResultRepository(ABC):
    @abstractmethod
    def save(self, record: dict[str, Any]) -> None: ...

    @abstractmethod
    def get(self, analysis_id: str, result_id: str) -> dict[str, Any] | None: ...

    @abstractmethod
    def find_by_cache_key(self, analysis_id: str, mission_kind: str, cache_key: str) -> dict[str, Any] | None: ...

    @abstractmethod
    def list_for_analysis(
        self,
        analysis_id: str,
        *,
        mission_kind: str | None = None,
        limit: int = 25,
    ) -> list[dict[str, Any]]: ...


class SQLiteMissionResultRepository(MissionResultRepository):
    def __init__(self, db: Any) -> None:
        self._db = db

    @staticmethod
    def _row_to_dict(row: Any) -> dict[str, Any]:
        return {
            "result_id": row["result_id"],
            "analysis_id": row["analysis_id"],
            "project_id": row["project_id"],
            "owner_user_id": row["owner_user_id"],
            "mission_kind": row["mission_kind"],
            "profile_id": row["profile_id"],
            "revision_id": row["revision_id"],
            "hazard_version": int(row["hazard_version"]),
            "mission_cache_key": row["mission_cache_key"],
            "status": row["status"],
            "job_id": row["job_id"],
            "summary": json.loads(row["summary_json"]),
            "payload_storage_key": row["payload_storage_key"],
            "result_sha256": row["result_sha256"],
            "created_utc": row["created_utc"],
        }

    def save(self, record: dict[str, Any]) -> None:
        now = record.get("created_utc") or _utc_now()
        with self._db.transaction() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO mission_results (
                    result_id, analysis_id, project_id, owner_user_id, mission_kind,
                    profile_id, revision_id, hazard_version, mission_cache_key, status,
                    job_id, summary_json, payload_storage_key, result_sha256, created_utc
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    record["result_id"],
                    record["analysis_id"],
                    record.get("project_id", "proj_local_demo"),
                    record.get("owner_user_id", "local_demo"),
                    record["mission_kind"],
                    record["profile_id"],
                    record["revision_id"],
                    int(record["hazard_version"]),
                    record["mission_cache_key"],
                    record["status"],
                    record.get("job_id"),
                    _jdump(record["summary"]),
                    record["payload_storage_key"],
                    record["result_sha256"],
                    now,
                ),
            )

    def get(self, analysis_id: str, result_id: str) -> dict[str, Any] | None:
        with self._db.read_cursor() as cur:
            cur.execute(
                "SELECT * FROM mission_results WHERE analysis_id = ? AND result_id = ?",
                (analysis_id, result_id),
            )
            row = cur.fetchone()
            return self._row_to_dict(row) if row is not None else None

    def find_by_cache_key(self, analysis_id: str, mission_kind: str, cache_key: str) -> dict[str, Any] | None:
        with self._db.read_cursor() as cur:
            cur.execute(
                "SELECT * FROM mission_results WHERE analysis_id = ? AND mission_kind = ? AND mission_cache_key = ? ORDER BY created_utc DESC LIMIT 1",
                (analysis_id, mission_kind, cache_key),
            )
            row = cur.fetchone()
            return self._row_to_dict(row) if row is not None else None

    def list_for_analysis(
        self,
        analysis_id: str,
        *,
        mission_kind: str | None = None,
        limit: int = 25,
    ) -> list[dict[str, Any]]:
        with self._db.read_cursor() as cur:
            if mission_kind:
                cur.execute(
                    "SELECT * FROM mission_results WHERE analysis_id = ? AND mission_kind = ? ORDER BY created_utc DESC LIMIT ?",
                    (analysis_id, mission_kind, int(limit)),
                )
            else:
                cur.execute(
                    "SELECT * FROM mission_results WHERE analysis_id = ? ORDER BY created_utc DESC LIMIT ?",
                    (analysis_id, int(limit)),
                )
            return [self._row_to_dict(r) for r in cur.fetchall()]


class PostgresMissionResultRepository(MissionResultRepository):
    """PostgreSQL implementation preserving strict identical mission_results contracts."""

    def __init__(self, db: Any) -> None:
        self._db = db

    @staticmethod
    def _row_to_dict(row: Any) -> dict[str, Any]:
        s = row["summary_json"]
        if isinstance(s, str):
            s = json.loads(s)
        return {
            "result_id": row["result_id"],
            "analysis_id": row["analysis_id"],
            "project_id": row["project_id"],
            "owner_user_id": row["owner_user_id"],
            "mission_kind": row["mission_kind"],
            "profile_id": row["profile_id"],
            "revision_id": row["revision_id"],
            "hazard_version": int(row["hazard_version"]),
            "mission_cache_key": row["mission_cache_key"],
            "status": row["status"],
            "job_id": row["job_id"],
            "summary": s,
            "payload_storage_key": row["payload_storage_key"],
            "result_sha256": row["result_sha256"],
            "created_utc": str(row["created_utc"]),
        }

    def save(self, record: dict[str, Any]) -> None:
        with self._db.transaction() as conn:
            conn.execute(
                """
                INSERT INTO mission_results (
                    result_id, analysis_id, project_id, owner_user_id, mission_kind,
                    profile_id, revision_id, hazard_version, mission_cache_key, status,
                    job_id, summary_json, payload_storage_key, result_sha256
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s::jsonb, %s, %s)
                ON CONFLICT (result_id) DO UPDATE SET
                    status = EXCLUDED.status,
                    summary_json = EXCLUDED.summary_json,
                    payload_storage_key = EXCLUDED.payload_storage_key,
                    result_sha256 = EXCLUDED.result_sha256
                """,
                (
                    record["result_id"],
                    record["analysis_id"],
                    record.get("project_id", "proj_local_demo"),
                    record.get("owner_user_id", "local_demo"),
                    record["mission_kind"],
                    record["profile_id"],
                    record["revision_id"],
                    int(record["hazard_version"]),
                    record["mission_cache_key"],
                    record["status"],
                    record.get("job_id"),
                    _jdump(record["summary"]),
                    record["payload_storage_key"],
                    record["result_sha256"],
                ),
            )

    def get(self, analysis_id: str, result_id: str) -> dict[str, Any] | None:
        with self._db.connect() as conn:
            cur = conn.execute(
                "SELECT * FROM mission_results WHERE analysis_id = %s AND result_id = %s",
                (analysis_id, result_id),
            )
            row = cur.fetchone()
            return self._row_to_dict(row) if row is not None else None

    def find_by_cache_key(self, analysis_id: str, mission_kind: str, cache_key: str) -> dict[str, Any] | None:
        with self._db.connect() as conn:
            cur = conn.execute(
                "SELECT * FROM mission_results WHERE analysis_id = %s AND mission_kind = %s AND mission_cache_key = %s ORDER BY created_utc DESC LIMIT 1",
                (analysis_id, mission_kind, cache_key),
            )
            row = cur.fetchone()
            return self._row_to_dict(row) if row is not None else None

    def list_for_analysis(
        self,
        analysis_id: str,
        *,
        mission_kind: str | None = None,
        limit: int = 25,
    ) -> list[dict[str, Any]]:
        with self._db.connect() as conn:
            if mission_kind:
                cur = conn.execute(
                    "SELECT * FROM mission_results WHERE analysis_id = %s AND mission_kind = %s ORDER BY created_utc DESC LIMIT %s",
                    (analysis_id, mission_kind, int(limit)),
                )
            else:
                cur = conn.execute(
                    "SELECT * FROM mission_results WHERE analysis_id = %s ORDER BY created_utc DESC LIMIT %s",
                    (analysis_id, int(limit)),
                )
            return [self._row_to_dict(r) for r in cur.fetchall()]
