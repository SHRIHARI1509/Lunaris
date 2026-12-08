"""Local scientific annotation review application (stdlib HTTP server + HTML5 Canvas)."""
from __future__ import annotations

import argparse
import csv
import json
import mimetypes
from datetime import datetime, timezone
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

from ml.datasets import stage01 as s1
from ml.datasets import stage01b as s1b
from ml.datasets import stage01c as s1c
from ml.review_app.auth import ReviewerAuthManager
from ml.review_app.corrections import (
    append_audit_event,
    confirm_no_change_adjudication as _confirm_no_change,
    enforce_second_reviewer_rule,
    get_latest_polygon_correction,
    load_original_polygons,
    record_no_change_adjudication,
    save_polygon_correction,
)

STATIC_DIR = Path(__file__).resolve().parent / "static"


class ReviewStore:
    """Thread-safe file-backed store for review queues, decisions, corrections, and progress."""

    def __init__(
        self,
        extracted_root: Path = s1b.EXTRACTED_DIR,
        review_dir: Path = s1c.REVIEW_DIR,
        require_auth: bool = True,
    ) -> None:
        self.extracted_root = extracted_root.resolve()
        self.review_dir = review_dir
        self.queue_path = review_dir / "review_queue.csv"
        self.decisions_path = review_dir / "review_decisions.csv"
        self.progress_path = review_dir / "review_progress.json"
        self.corrections_path = review_dir / "annotation_corrections.json"
        self.auth = ReviewerAuthManager(review_dir, require_auth=require_auth)

    def list_queue(self, queue_type: str = "", region_group: str = "", only_pending: bool = False) -> list[dict[str, Any]]:
        rows = s1b._read_csv(self.queue_path) if self.queue_path.is_file() else []
        decisions = s1c.load_review_decisions(self.review_dir)
        out = []
        for r in rows:
            if queue_type == "eval_core_subset":
                if r.get("eval_core_subset") != "True":
                    continue
            elif queue_type == "evaluation_val":
                if r["queue_type"] != "evaluation_val_test" or r["proposed_split"] != "val":
                    continue
            elif queue_type == "evaluation_test":
                if r["queue_type"] != "evaluation_val_test" or r["proposed_split"] != "test":
                    continue
            elif queue_type == "correction_val":
                dec_cur = decisions.get(r["image"])
                if r["proposed_split"] != "val" or not dec_cur or dec_cur.get("decision") != "correction_requested":
                    continue
            elif queue_type == "correction_test":
                dec_cur = decisions.get(r["image"])
                if r["proposed_split"] != "test" or not dec_cur or dec_cur.get("decision") != "correction_requested":
                    continue
            elif queue_type and r["queue_type"] != queue_type:
                continue
            if region_group and r["region_group"] != region_group:
                continue
            dec = decisions.get(r["image"])
            if only_pending and dec and dec.get("decision") in ("approved", "rejected", "correction_requested", "unresolved"):
                continue
            out.append({**r, "existing_decision": dec or None})
        return out

    def get_polygons(self, label_rel: str, image: str = "") -> dict[str, Any]:
        orig = load_original_polygons(self.extracted_root, label_rel)
        latest_corr = get_latest_polygon_correction(self.review_dir, image) if image else None
        return {
            "polygons": orig,
            "corrected_polygons": latest_corr.get("polygons") if latest_corr else None,
            "latest_correction": {
                "tile_version": latest_corr.get("tile_version"),
                "reviewer_id": latest_corr.get("reviewer_id"),
                "timestamp_utc": latest_corr.get("timestamp_utc"),
                "rationale": latest_corr.get("rationale"),
                "changed_polygons": latest_corr.get("changed_polygons"),
            } if latest_corr else None,
        }

    def save_correction(self, payload: dict[str, Any], session_token: str | None = None) -> dict[str, Any]:
        verified_id, auth_mode = self.auth.resolve_reviewer(session_token, str(payload.get("reviewer_id", "")))
        return save_polygon_correction(
            self.extracted_root,
            self.review_dir,
            {**payload, "reviewer_id": verified_id, "auth_mode": auth_mode},
        )

    def save_no_change_adjudication(self, payload: dict[str, Any], session_token: str | None = None) -> dict[str, Any]:
        verified_id, auth_mode = self.auth.resolve_reviewer(session_token, str(payload.get("reviewer_id", "")))
        return record_no_change_adjudication(
            self.extracted_root,
            self.review_dir,
            {**payload, "reviewer_id": verified_id},
            auth_mode=auth_mode,
        )

    def confirm_no_change_adjudication(self, payload: dict[str, Any], session_token: str | None = None) -> dict[str, Any]:
        verified_id, auth_mode = self.auth.resolve_reviewer(session_token, str(payload.get("reviewer_id", "")))
        conf = _confirm_no_change(
            self.extracted_root,
            self.review_dir,
            {**payload, "reviewer_id": verified_id},
            auth_mode=auth_mode,
        )
        image = conf["image"]
        q_row = next((r for r in self.list_queue() if r["image"] == image), {})
        dec_res = self.record_decision(
            {
                "image": image,
                "source_id": payload.get("source_id") or q_row.get("source_id", ""),
                "region_group": payload.get("region_group") or q_row.get("region_group", ""),
                "proposed_split": payload.get("proposed_split") or q_row.get("proposed_split", ""),
                "decision": conf["outcome"],
                "allow_update": True,
                "comments": conf.get("comments") or f"Confirmed no-change adjudication rev {conf['adjudication_revision']}",
                "reviewer_id": verified_id,
            },
            session_token=session_token,
        )
        return {"confirmation": conf, "decision": dec_res}

    def record_decision(self, payload: dict[str, Any], session_token: str | None = None) -> dict[str, Any]:
        reviewer_id, auth_mode = self.auth.resolve_reviewer(session_token, str(payload.get("reviewer_id", "")))
        decision = str(payload.get("decision", "")).strip()
        if decision not in (
            "approved",
            "approved_no_change",
            "corrected_and_approved",
            "rejected",
            "correction_requested",
            "unresolved",
        ):
            raise ValueError(f"Invalid decision: {decision}")
        image = str(payload.get("image", "")).strip()
        if not image:
            raise ValueError("image path is required.")
        if payload.get("modify_source_labels"):
            raise ValueError("Modifying original source labels is prohibited; record versioned correction notes instead.")

        comments = str(payload.get("comments", "")).strip()
        if decision in ("rejected", "correction_requested", "unresolved") and not comments:
            raise ValueError(f"comments are required when decision is '{decision}'.")

        decisions = s1c.load_review_decisions(self.review_dir)
        if image in decisions and not payload.get("allow_update", False):
            raise ValueError(
                f"Duplicate decision blocked for {image}; pass allow_update=true to intentionally revise."
            )
        latest_corr = enforce_second_reviewer_rule(
            self.review_dir,
            image,
            reviewer_id,
            expected_tile_version=payload.get("expected_tile_version"),
            expected_polygons_sha256=payload.get("expected_polygons_sha256"),
        )
        now_utc = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        entry = {
            "image": image,
            "source_id": str(payload.get("source_id", "")),
            "region_group": str(payload.get("region_group", "")),
            "proposed_split": str(payload.get("proposed_split", "")),
            "decision": decision,
            "incomplete_coverage": str(bool(payload.get("incomplete_coverage", False))),
            "suspected_missing_boulders": str(bool(payload.get("suspected_missing_boulders", False))),
            "questionable_annotations": str(bool(payload.get("questionable_annotations", False))),
            "reviewer_id": reviewer_id,
            "reviewed_utc": now_utc,
            "comments": comments,
        }
        s1c.append_review_decision(self.review_dir, entry)

        if decision in ("correction_requested", "unresolved") or payload.get("correction_note"):
            corrs = json.loads(self.corrections_path.read_text(encoding="utf-8")) if self.corrections_path.is_file() else []
            corrs.append({
                "revision": len(corrs) + 1,
                "image": image,
                "source_id": entry["source_id"],
                "proposed_split": entry["proposed_split"],
                "decision": decision,
                "reviewer_id": reviewer_id,
                "auth_mode": auth_mode,
                "timestamp_utc": now_utc,
                "incomplete_coverage": bool(payload.get("incomplete_coverage", False)),
                "suspected_missing_boulders": bool(payload.get("suspected_missing_boulders", False)),
                "questionable_annotations": bool(payload.get("questionable_annotations", False)),
                "correction_note": str(payload.get("correction_note") or comments),
            })
            s1b._write_json(self.corrections_path, corrs)

        progress = s1c.compute_review_progress(self.review_dir)
        s1b._write_json(self.progress_path, progress)
        append_audit_event(self.review_dir, {
            "event": "independent_review_decision" if latest_corr else "review_decision",
            "timestamp_utc": now_utc,
            "image": image,
            "proposed_split": entry["proposed_split"],
            "decision": decision,
            "reviewer_id": reviewer_id,
            "auth_mode": auth_mode,
            "correction_version": latest_corr.get("tile_version") if latest_corr else None,
            "polygons_sha256": latest_corr.get("polygons_sha256") if latest_corr else None,
            "correction_author": latest_corr.get("reviewer_id") if latest_corr else None,
        })
        return {"decision": entry, "progress": progress}


def make_handler(store: ReviewStore):
    """Create HTTP request handler bound to a ReviewStore."""

    class ReviewHandler(BaseHTTPRequestHandler):
        def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
            return

        def _send_json(self, data: Any, status: int = 200, extra_headers: list[tuple[str, str]] | None = None) -> None:
            body = json.dumps(data).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
            if extra_headers:
                for hk, hv in extra_headers:
                    self.send_header(hk, hv)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self) -> None:  # noqa: N802
            parsed = urlparse(self.path)
            if parsed.path == "/api/session":
                tok = self._session_token()
                sess = store.auth.sessions.get(tok) if tok else None
                self._send_json({
                    "require_auth": store.auth.require_auth,
                    "authenticated": sess is not None,
                    "reviewer_id": sess["reviewer_id"] if sess else None,
                    "role": sess["role"] if sess else None,
                })
                return
            if parsed.path in ("/", "/index.html"):
                html = (STATIC_DIR / "index.html").read_bytes()
                self.send_response(HTTPStatus.OK)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
                self.send_header("Content-Length", str(len(html)))
                self.end_headers()
                self.wfile.write(html)
                return

            if parsed.path == "/api/queue":
                qs = parse_qs(parsed.query)
                qt = qs.get("queue_type", [""])[0]
                rg = qs.get("region_group", [""])[0]
                pending = qs.get("only_pending", ["false"])[0].lower() == "true"
                items = store.list_queue(queue_type=qt, region_group=rg, only_pending=pending)
                groups = sorted({r["region_group"] for r in store.list_queue()})
                self._send_json({
                    "items": items,
                    "groups": groups,
                    "progress": s1c.compute_review_progress(store.review_dir),
                })
                return

            if parsed.path == "/api/polygons":
                qs = parse_qs(parsed.query)
                lbl = qs.get("label", [""])[0]
                img = qs.get("image", [""])[0]
                self._send_json(store.get_polygons(lbl, image=img))
                return

            if parsed.path == "/api/image":
                qs = parse_qs(parsed.query)
                img_rel = qs.get("path", [""])[0]
                img_path = (store.extracted_root / img_rel).resolve()
                if not img_path.is_relative_to(store.extracted_root) or not img_path.is_file():
                    self.send_error(HTTPStatus.NOT_FOUND, "Image not found")
                    return
                data = img_path.read_bytes()
                ctype = mimetypes.guess_type(img_path.name)[0] or "image/png"
                self.send_response(HTTPStatus.OK)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
                return

            self.send_error(HTTPStatus.NOT_FOUND, "Unknown endpoint")

        def _session_token(self) -> str | None:
            auth_hdr = self.headers.get("Authorization", "")
            if auth_hdr.startswith("Bearer "):
                return auth_hdr[7:].strip()
            cookie = self.headers.get("Cookie", "")
            for part in cookie.split(";"):
                k, _, v = part.strip().partition("=")
                if k == "lunaris_session" and v:
                    return v
            return None

        def do_POST(self) -> None:  # noqa: N802
            parsed = urlparse(self.path)
            if parsed.path not in (
                "/api/decision",
                "/api/correction",
                "/api/no_change_adjudication",
                "/api/confirm_no_change",
                "/api/login",
                "/api/logout",
            ):
                self.send_error(HTTPStatus.NOT_FOUND, "Unknown endpoint")
                return
            length = int(self.headers.get("Content-Length", "0"))
            payload = json.loads(self.rfile.read(length).decode("utf-8")) if length > 0 else {}
            token = self._session_token()
            try:
                if parsed.path == "/api/login":
                    sess = store.auth.login(str(payload.get("reviewer_id", "")), str(payload.get("passcode", "")))
                    cookie_hdr = f"lunaris_session={sess['token']}; HttpOnly; SameSite=Strict; Path=/"
                    self._send_json(sess, status=200, extra_headers=[("Set-Cookie", cookie_hdr)])
                    return
                if parsed.path == "/api/logout":
                    if token:
                        store.auth.logout(token)
                    self._send_json(
                        {"ok": True},
                        status=200,
                        extra_headers=[("Set-Cookie", "lunaris_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0")],
                    )
                    return
                if parsed.path == "/api/correction":
                    res = store.save_correction(payload, session_token=token)
                elif parsed.path == "/api/no_change_adjudication":
                    res = store.save_no_change_adjudication(payload, session_token=token)
                elif parsed.path == "/api/confirm_no_change":
                    res = store.confirm_no_change_adjudication(payload, session_token=token)
                else:
                    res = store.record_decision(payload, session_token=token)
                self._send_json(res, status=200)
            except ValueError as exc:
                msg = str(exc)
                code = 401 if "Authenticated reviewer session required" in msg else 400
                self._send_json({"error": msg}, status=code)

    return ReviewHandler


def run_server(
    host: str = "127.0.0.1",
    port: int = 8765,
    allow_legacy_unauthenticated: bool = False,
) -> None:
    store = ReviewStore(require_auth=not allow_legacy_unauthenticated)
    server = ThreadingHTTPServer((host, port), make_handler(store))
    mode = "LEGACY_UNAUTHENTICATED_DEV" if allow_legacy_unauthenticated else "AUTHENTICATED_REQUIRED"
    print(f"LUNARIS Review App ({mode}) running at http://{host}:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--host", default="127.0.0.1")
    p.add_argument("--port", type=int, default=8765)
    p.add_argument(
        "--allow-legacy-unauthenticated",
        action="store_true",
        help="Development-only flag to disable required reviewer authentication.",
    )
    args = p.parse_args()
    run_server(args.host, args.port, allow_legacy_unauthenticated=args.allow_legacy_unauthenticated)


if __name__ == "__main__":
    main()
