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

STATIC_DIR = Path(__file__).resolve().parent / "static"


class ReviewStore:
    """Thread-safe file-backed store for review queues, decisions, corrections, and progress."""

    def __init__(
        self,
        extracted_root: Path = s1b.EXTRACTED_DIR,
        review_dir: Path = s1c.REVIEW_DIR,
    ) -> None:
        self.extracted_root = extracted_root.resolve()
        self.review_dir = review_dir
        self.queue_path = review_dir / "review_queue.csv"
        self.decisions_path = review_dir / "review_decisions.csv"
        self.progress_path = review_dir / "review_progress.json"
        self.corrections_path = review_dir / "annotation_corrections.json"

    def list_queue(self, queue_type: str = "", region_group: str = "", only_pending: bool = False) -> list[dict[str, Any]]:
        rows = s1b._read_csv(self.queue_path) if self.queue_path.is_file() else []
        decisions = s1c.load_review_decisions(self.review_dir)
        out = []
        for r in rows:
            if queue_type == "eval_core_subset":
                if r.get("eval_core_subset") != "True":
                    continue
            elif queue_type and r["queue_type"] != queue_type:
                continue
            if region_group and r["region_group"] != region_group:
                continue
            dec = decisions.get(r["image"])
            if only_pending and dec and dec.get("decision") in ("approved", "rejected", "correction_requested"):
                continue
            out.append({**r, "existing_decision": dec or None})
        return out

    def get_polygons(self, label_rel: str) -> list[dict[str, Any]]:
        lbl_path = (self.extracted_root / label_rel).resolve()
        if not lbl_path.is_relative_to(self.extracted_root) or not lbl_path.is_file():
            return []
        polys = []
        for idx, line in enumerate(lbl_path.read_text(encoding="utf-8-sig").splitlines(), 1):
            if not line.strip():
                continue
            parts = line.split()
            xy = [float(v) for v in parts[1:]]
            pts = [[xy[i], xy[i + 1]] for i in range(0, len(xy), 2)]
            xs = [p[0] for p in pts]
            ys = [p[1] for p in pts]
            max_px = max((max(xs) - min(xs)) * 500.0, (max(ys) - min(ys)) * 500.0)
            polys.append({"line": idx, "class_id": parts[0], "points": pts, "max_dim_px": round(max_px, 2)})
        return polys

    def record_decision(self, payload: dict[str, Any]) -> dict[str, Any]:
        reviewer_id = str(payload.get("reviewer_id", "")).strip()
        if not reviewer_id:
            raise ValueError("reviewer_id is required; never fabricate reviewer identity.")
        decision = str(payload.get("decision", "")).strip()
        if decision not in ("approved", "rejected", "correction_requested"):
            raise ValueError(f"Invalid decision: {decision}")
        image = str(payload.get("image", "")).strip()
        if not image:
            raise ValueError("image path is required.")

        decisions = s1c.load_review_decisions(self.review_dir)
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
            "comments": str(payload.get("comments", "")).strip(),
        }
        decisions[image] = entry
        ordered = [decisions[k] for k in sorted(decisions)]
        s1.write_csv(self.decisions_path, s1c.REVIEW_DECISION_FIELDS, ordered)

        if decision == "correction_requested" or payload.get("correction_note"):
            corrs = json.loads(self.corrections_path.read_text(encoding="utf-8")) if self.corrections_path.is_file() else []
            corrs.append({
                "image": image,
                "source_id": entry["source_id"],
                "reviewer_id": reviewer_id,
                "timestamp_utc": now_utc,
                "incomplete_coverage": bool(payload.get("incomplete_coverage", False)),
                "suspected_missing_boulders": bool(payload.get("suspected_missing_boulders", False)),
                "questionable_annotations": bool(payload.get("questionable_annotations", False)),
                "correction_note": str(payload.get("correction_note") or entry["comments"]),
            })
            s1b._write_json(self.corrections_path, corrs)

        progress = s1c.compute_review_progress(self.review_dir)
        s1b._write_json(self.progress_path, progress)
        return {"decision": entry, "progress": progress}


def make_handler(store: ReviewStore):
    """Create HTTP request handler bound to a ReviewStore."""

    class ReviewHandler(BaseHTTPRequestHandler):
        def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
            return

        def _send_json(self, data: Any, status: int = 200) -> None:
            body = json.dumps(data).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self) -> None:  # noqa: N802
            parsed = urlparse(self.path)
            if parsed.path in ("/", "/index.html"):
                html = (STATIC_DIR / "index.html").read_bytes()
                self.send_response(HTTPStatus.OK)
                self.send_header("Content-Type", "text/html; charset=utf-8")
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
                self._send_json({"polygons": store.get_polygons(lbl)})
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

        def do_POST(self) -> None:  # noqa: N802
            parsed = urlparse(self.path)
            if parsed.path != "/api/decision":
                self.send_error(HTTPStatus.NOT_FOUND, "Unknown endpoint")
                return
            length = int(self.headers.get("Content-Length", "0"))
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            try:
                res = store.record_decision(payload)
                self._send_json(res, status=200)
            except ValueError as exc:
                self._send_json({"error": str(exc)}, status=400)

    return ReviewHandler


def run_server(host: str = "127.0.0.1", port: int = 8765) -> None:
    store = ReviewStore()
    server = ThreadingHTTPServer((host, port), make_handler(store))
    print(f"LUNARIS Review App running at http://{host}:{port}")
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
    args = p.parse_args()
    run_server(args.host, args.port)


if __name__ == "__main__":
    main()
