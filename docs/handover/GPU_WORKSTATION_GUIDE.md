# LUNARIS V3.1 — RTX 5070 Workstation & Optional Colab GPU Execution Guide

**Active Repository:** `C:\FILES\LUNARIS` (`integration/stage02-sync`)  
**Primary GPU Target:** NVIDIA GeForce RTX 5070 Laptop GPU (`8,123` MB VRAM, CUDA `12.8`, Windows `ml/environment/`).  
**Secondary Optional Target:** Google Colab GPU (`ml/requirements-colab.txt` + `ml/notebooks/LUNARIS_Stage02_Training.ipynb`).

---

## 1. Teammate RTX 5070 Environment Setup (`C:\FILES\LUNARIS`)

```powershell
cd C:\FILES\LUNARIS

# 1. If .venv-train is not yet set up on the RTX 5070 machine:
.\ml\environment\setup_training.ps1

# 2. Install additional integrated perception/evaluation packages WITHOUT replacing cu128 PyTorch:
.\.venv-train\Scripts\python.exe -m pip install sahi>=0.14.0 scikit-image>=0.24.0 scikit-learn>=1.5.0 pandas>=2.2.0 tensorboard>=2.18.0 pytest>=8.0.0

# 3. Verify readiness & GPU visibility (non-destructive):
.\.venv-train\Scripts\python.exe -m ml.training.readiness
.\.venv-train\Scripts\python.exe -m ml.training.train --exp E01 --preflight-only
```

---

## 2. Preserved Historical Runs (Do Not Overwrite)
- `runs/stage02b/EXP-A_*`, `EXP-B_*`, `EXP-C_*` remain intact in `runs/stage02b/`.
- All new controlled experiments run via `python -m ml.training.train` write into separate `ml/runs/E01_*` .. `ml/runs/E08_*` directories, apply `apply_head_max_det(model, 1000)` automatically, and record provenance + actual completed epochs.

---

## 3. Controlled GPU Experiment Queue (`Val`-Only Selection!)

Run strictly in order, checking validation (`val` ONLY — **NEVER** run `test` during selection):

### Experiment 1 — `E01`: COCO-Pretrained YOLO26s-seg Manual Baseline (`640`, `mask_ratio=2`)
```powershell
.\.venv-train\Scripts\python.exe -m ml.training.train --exp E01 --device 0
```
- **Config:** `ml/configs/experiments/E01_manual_baseline.yaml` (`yolo26s-seg.pt`, `lunar_manual_v1`, `imgsz=640`, `mask_ratio=2`, `epochs=100`, `patience=20`, `batch=4`, `seed=42`, `max_det=1000`, `single_cls=true`, `overlap_mask=false`).

### Experiment 2 — `E05`: Locked Architecture Comparator (`YOLO11s-seg`, `640`, `mask_ratio=2`)
```powershell
.\.venv-train\Scripts\python.exe -m ml.training.train --exp E05 --device 0
```
- **Config:** `ml/configs/experiments/E05_comparator_yolo11s.yaml` (`yolo11s-seg.pt`, matched budget/seed/dataset to `E01`; required for **G1** comparator gate).

### Experiment 3 — `E02`: High-Resolution Scale & Mask-Ratio Study (`1024`, `mask_ratio=1`)
```powershell
.\.venv-train\Scripts\python.exe -m ml.training.train --exp E02 --device 0
```
- **Config:** `ml/configs/experiments/E02_highres_1024.yaml` (`yolo26s-seg.pt`, `imgsz=1024`, `mask_ratio=1`, `batch=2` with OOM backoff for `8 GB` VRAM).

### Experiment 4 — `E04`: Two-Stage Low-LR Manual Fine-Tuning (`lr0=0.0002`, `cos_lr=true`)
```powershell
.\.venv-train\Scripts\python.exe -m ml.training.train --exp E04 --device 0
```
- **Config:** `ml/configs/experiments/E04_curriculum_finetune.yaml` (Stage 1 `EXP-B` `lr0=0.002` -> Stage 2 `EXP-A` `lr0=0.0002`, `lrf=0.01`, `cos_lr=true`, `warmup_epochs=1.0`, `patience=20`).

### Experiment 5 — `E08`: Higher-Capacity Challenger (`YOLO26m-seg`, `640`, `mask_ratio=2`)
```powershell
.\.venv-train\Scripts\python.exe -m ml.training.train --exp E08 --device 0
```
- **Config:** `ml/configs/experiments/E08_challenger_yolo26m.yaml` (`yolo26m-seg.pt`, `imgsz=640`, `batch=2`, `max_det=1000`).

---

## 4. Optional Google Colab Fallback
- Rebuild fresh Colab ZIP from `C:\FILES\LUNARIS`:
  ```powershell
  .\.venv-ml\Scripts\python.exe -m ml.training.build_colab_ready
  ```
- Upload `COLAB_READY/LUNARIS_TRAINING.ipynb` & `COLAB_READY/LUNARIS_TRAINING_BUNDLE.zip` (note: local `COLAB_READY` ZIP in `C:\FILES\LUNARIS` reflects `idxy` unless rebuilt after teammate dataset reconstruction!). Notebook installs `ml/requirements-colab.txt` and never touches Windows `ml/requirements-lock.txt`.
