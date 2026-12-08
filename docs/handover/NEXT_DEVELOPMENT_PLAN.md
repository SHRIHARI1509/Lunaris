# LUNARIS V3.1 — Next Development Plan & Remaining Tasks

Aligned to the locked seven-stage architecture in [docs/TECHNICAL_LOCK.md](../TECHNICAL_LOCK.md) from active workspace `C:\FILES\LUNARIS` (`integration/stage02-sync`).

---

## Stage 01 Remaining Governance Item
1. **Third-Reviewer Conflict Resolution (`disagreement_queue.csv`):** Adjudicate the `25` high-priority evaluation conflicts (`24` rejected by `idxy` / approved by `rix`/`oxo` + `1` LF-normalized edit) and `15` coldspot disagreements without bias or post-hoc test peeking ([ANNOTATION_DISAGREEMENT_REPORT.md](ANNOTATION_DISAGREEMENT_REPORT.md)).

## Stage 02 Remaining Tasks (Required Before G1 Sign-Off & Before Stage 03)
2. **Transfer `EXP-A` & `EXP-B` Checkpoints from Teammate RTX 5070 Workstation (Optional Restoration):** Recover `runs/stage02b/EXP-B_yolo26s-seg_20261207T172232Z/train/weights/best.pt` (`sha256: 65582c20...44d473`) if running `test_11` unskipped or warm-starting Stage 2 fine-tuning locally on GPU.
3. **Run Controlled RTX 5070 GPU Training Queue ([GPU_WORKSTATION_GUIDE.md](GPU_WORKSTATION_GUIDE.md)):**
   - `E01`: COCO-pretrained `yolo26s-seg.pt`, `imgsz=640`, `mask_ratio=2`, `max_det=1000`, `batch=4`, `seed=42`.
   - `E05`: Locked comparator `yolo11s-seg.pt`, `imgsz=640`, `mask_ratio=2`, `max_det=1000`, `batch=4`, `seed=42`.
   - `E02`: High-res `yolo26s-seg.pt`, `imgsz=1024`, `mask_ratio=1`, `batch=2`.
   - `E04`: Two-stage low-LR curriculum (`lr0=0.0002`, `cos_lr=true`, `warmup_epochs=1.0`).
   - `E08`: Higher-capacity challenger `yolo26m-seg.pt`, `imgsz=640`, `batch=2`.
4. **Select & Calibrate Winning Stage 02 Model (`val` Only -> Single Independent Test Check -> Freeze for Stage 03):**
   - Benchmark all GPU candidates on `shared_evaluation_v1/val` (and conflict-free consensus `val`), verify Platt/Isotonic calibration, then execute one-time frozen test check under the updated Stage 02 evaluation protocol.
   - Sign off **G1** only once comparator, stratified detectability, calibration, and target trade-offs are verified.

## Downstream Stages (Do Not Start Until Stage 02 / G1 Signed Off)
- **Stage 03 — Geospatial, Hazard & Uncertainty Intelligence (G2):** Register Apollo 17 `0.6 m/px` detections with `2.0 m/px` DTM/slope/coverage (`IAU_2015:30100`), implement moving-window density, polygon area fraction, and 4-class hazard/unknown layers (`low`, `caution`, `high`, `unknown`).
- **Stage 04 — Backend, APIs & Infrastructure (G3):** Expand [backend/main.py](../../backend/main.py) into FastAPI API V1 (`POST /v1/regions`, `/analyses`, `/hazards`, `/landing`, `/rover`, `PATCH /v1/boulders/{id}`).
- **Stage 05 — Frontend & Interactive Lunar Mission Control (G3):** Build Next.js App Router + CesiumJS Moon ellipsoid dual-mode workstation inside `frontend/`.
- **Stage 06 — Advanced Landing & Mission Intelligence (G4–G6):** Implement lander footprint/pose optimization (`F01`–`F13`), Monte Carlo / Sobol conditional exposure `P(H)`/`P(U)`, and A* rover path planning (`F07`).
- **Stage 07 — Integration, Scientific Validation & Deployment (G7):** Complete comparative validation (`G5`), Docker Compose packaging, and performance benchmarks.
