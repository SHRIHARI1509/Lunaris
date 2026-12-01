import json
import math
import tempfile
import unittest
from pathlib import Path
from PIL import Image

from ml.datasets import stage01 as s1
from ml.datasets import stage01b as s1b
from ml.datasets import stage01c as s1c
from ml.geometry.lunar_crs import (
    LUNAR_RADIUS_M,
    LunarEquirectangularCRS,
    RasterGrid,
    lunar_geodesic_distance_m,
    normalize_lon_east_180,
    normalize_lon_east_360,
    verify_raster_alignment,
)
from ml.review_app.app import ReviewStore


def _make_stage01c_fixture(root: Path):
    """Build a synthetic multi-group lunar dataset with 13 manual + 2 coldspot groups."""
    extracted = root / "extracted"
    manifests = root / "manifests"
    meta = root / "metadata"
    review = manifests / "review"
    prepared = root / "prepared"
    apollo = root / "apollo17"
    for d in (manifests, meta, review, prepared, apollo):
        d.mkdir(parents=True, exist_ok=True)

    raw_inv = {}
    lroc_meta = {}
    # 13 manual sources (so exact 7/3/3 split runs) + 2 coldspots (1 overlapping manual_01)
    for i in range(13):
        sid = f"M2000000{i:02d}"
        site = f"manual_site_{i:02d}"
        split = ("train", "validation", "test")[i % 3]
        (extracted / split / "images").mkdir(parents=True, exist_ok=True)
        (extracted / split / "labels").mkdir(parents=True, exist_ok=True)
        for t in range(1 + (i % 3)):
            stem = f"{sid}_{t:05d}_image"
            Image.new("L", (50, 50), 20 + i * 10 + t).save(extracted / split / "images" / f"{stem}.png")
            (extracted / split / "labels" / f"{stem}.txt").write_text("0 0.2 0.2 0.4 0.2 0.4 0.4\n", encoding="utf-8")
        lat = -30.0 + i * 5.0
        lon = 10.0 + i * 20.0
        gsd = 0.5 + (i % 4) * 0.2
        raw_inv[sid] = {
            "raw_category": "moon", "raw_site": site, "crs_wkt": "MOON_WKT",
            "crs_params": {"geogcs": "GCS_MOON", "projection": "Equidistant_Cylindrical"},
            "mapped_tile_polygons": 2, "mapped_area_km2": 0.2, "projected_tile_gsd_m_per_px": gsd,
            "lonlat_bbox": {"west_lon": lon, "south_lat": lat, "east_lon": lon + 0.05, "north_lat": lat + 0.05},
        }
        lroc_meta[sid] = {
            f"{sid}LE": {
                "Product": f"{sid}LE", "Target name": "MOON", "Resolution": str(gsd),
                "Scaled pixel width": str(gsd), "Scaled pixel height": str(gsd), "Incidence angle": "42.0",
                "Center latitude": str(lat), "Center longitude": str(lon),
                "Upper left longitude": str(lon), "Upper left latitude": str(lat),
                "Upper right longitude": str(lon + 0.05), "Upper right latitude": str(lat),
                "Lower right longitude": str(lon + 0.05), "Lower right latitude": str(lat + 0.05),
                "Lower left longitude": str(lon), "Lower left latitude": str(lat + 0.05),
            }
        }

    # Add 2 coldspot sources
    for j, (sid, site, lat, lon) in enumerate([("M300000001", "cold_site_a", 5.0, 260.0), ("M300000002", "cold_site_b", 15.0, 280.0)]):
        (extracted / "train/images").mkdir(parents=True, exist_ok=True)
        (extracted / "train/labels").mkdir(parents=True, exist_ok=True)
        stem = f"{sid}_00001_image"
        Image.new("L", (50, 50), 200 + j).save(extracted / "train/images" / f"{stem}.png")
        (extracted / "train/labels" / f"{stem}.txt").write_text("0 0.1 0.1 0.3 0.1 0.3 0.3\n", encoding="utf-8")
        raw_inv[sid] = {
            "raw_category": "coldspots", "raw_site": site, "crs_wkt": "MOON_WKT",
            "crs_params": {"geogcs": "GCS_MOON", "projection": "Equidistant_Cylindrical"},
            "mapped_tile_polygons": 1, "mapped_area_km2": 0.1, "projected_tile_gsd_m_per_px": 0.6,
            "lonlat_bbox": {"west_lon": lon, "south_lat": lat, "east_lon": lon + 0.05, "north_lat": lat + 0.05},
        }
        lroc_meta[sid] = {
            f"{sid}LE": {
                "Product": f"{sid}LE", "Target name": "MOON", "Resolution": "0.6",
                "Scaled pixel width": "0.6", "Scaled pixel height": "0.6", "Incidence angle": "45.0",
                "Center latitude": str(lat), "Center longitude": str(lon),
                "Upper left longitude": str(lon), "Upper left latitude": str(lat),
                "Upper right longitude": str(lon + 0.05), "Upper right latitude": str(lat),
                "Lower right longitude": str(lon + 0.05), "Lower right latitude": str(lat + 0.05),
                "Lower left longitude": str(lon), "Lower left latitude": str(lat + 0.05),
            }
        }

    (meta / "raw_archive_inventory.json").write_text(json.dumps(raw_inv), encoding="utf-8")
    (meta / "lroc_pds_metadata.json").write_text(json.dumps(lroc_meta), encoding="utf-8")
    (meta / "hirise_pds_metadata.json").write_text("{}", encoding="utf-8")
    (meta / "sources.json").write_text(json.dumps({"primary": {"license_verified": True}, "demo": {"overlaps_training_sources": False}}), encoding="utf-8")

    s1.audit(extracted, manifests)
    s1b.run_curation(extracted, manifests, meta, prepared / "lunar_v1", apollo, root / "data_card.md", seed=42)
    return extracted, manifests, meta, review, prepared, apollo


class Stage01CTests(unittest.TestCase):
    def test_lunar_crs_and_alignment(self):
        crs = LunarEquirectangularCRS(central_meridian_deg=180.0, standard_parallel_1_deg=20.0)
        x, y = crs.lonlat_to_xy(30.77, 20.19)
        lon, lat = crs.xy_to_lonlat(x, y, lon_360=True)
        self.assertAlmostEqual(lon, 30.77, places=6)
        self.assertAlmostEqual(lat, 20.19, places=6)
        self.assertAlmostEqual(normalize_lon_east_360(-30.0), 330.0)
        self.assertAlmostEqual(normalize_lon_east_180(330.0), -30.0)

        # Check lunar spherical distance (~30,323 m per deg of latitude at R=1,737,400 m)
        d_m = lunar_geodesic_distance_m(0.0, 0.0, 1.0, 0.0)
        self.assertAlmostEqual(d_m, 2.0 * math.pi * LUNAR_RADIUS_M / 360.0, places=3)

        g_ortho = RasterGrid(-4252500.0, 612500.0, 0.6, 0.6, 840, 840, crs)
        g_dem = RasterGrid(-4252500.0, 612500.0, 2.0, 2.0, 252, 252, crs)
        self.assertEqual(g_ortho.ground_sampling_distance_m(), 0.6)
        self.assertEqual(g_dem.ground_sampling_distance_m(), 2.0)
        align = verify_raster_alignment(g_ortho, g_dem)
        self.assertTrue(align["overlaps"])
        self.assertTrue(align["aligned_within_tol"])
        self.assertEqual(align["overlap_width_m"], 504.0)

    def test_deterministic_v2_split_provenance_and_gate(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            extracted, manifests, meta, review, prepared, apollo = _make_stage01c_fixture(root)
            r1 = s1c.run_stage01c(extracted, manifests, meta, review, prepared, apollo, seed=42)
            r2 = s1c.run_stage01c(extracted, manifests, meta, review, prepared, apollo, seed=42)
            self.assertEqual(
                r1["split_validation_report_v2"]["manual_split_diversity"],
                r2["split_validation_report_v2"]["manual_split_diversity"],
            )
            v2 = r1["split_validation_report_v2"]
            self.assertEqual(v2["manual_only_split_group_counts"], {"train": 7, "val": 3, "test": 3})
            self.assertEqual(v2["coldspots_in_eval_splits"], 0)
            self.assertTrue(v2["leakage_free"])

            # Shared evaluation consistency across EXP-A, EXP-B, EXP-C
            exp_m = r1["experiment_dataset_manifest"]
            self.assertEqual(exp_m["experiments"]["EXP-A"]["candidate_tile_counts"]["val"], exp_m["experiments"]["EXP-B"]["candidate_tile_counts"]["val"])
            self.assertEqual(exp_m["experiments"]["EXP-A"]["candidate_tile_counts"]["test"], exp_m["experiments"]["EXP-B"]["candidate_tile_counts"]["test"])
            self.assertFalse(exp_m["shared_evaluation"]["approved_for_evaluation"])
            self.assertEqual(r1["export_results"]["exported"], [])
            self.assertFalse(r1["g0_readiness_report"]["g0_passed"])

    def test_review_persistence_and_approved_export(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            extracted, manifests, meta, review, prepared, apollo = _make_stage01c_fixture(root)
            s1c.run_stage01c(extracted, manifests, meta, review, prepared, apollo, seed=42)
            store = ReviewStore(extracted, review)

            # Reject missing reviewer_id
            with self.assertRaises(ValueError):
                store.record_decision({"image": "x.png", "decision": "approved", "reviewer_id": ""})

            # Approve all tiles with a test reviewer identity in temp dir
            tile_rows = s1b._read_csv(manifests / "tile_audit.csv")
            v2_groups = s1b._read_csv(manifests / "geographic_groups_v2.csv")
            sid_split = {
                s.strip(): g["proposed_split"]
                for g in v2_groups
                for s in g["source_ids"].split(";")
            }
            sid_grp = {
                s.strip(): g["region_group"]
                for g in v2_groups
                for s in g["source_ids"].split(";")
            }
            for row in tile_rows:
                store.record_decision({
                    "image": row["image"],
                    "source_id": row["source_id"],
                    "region_group": sid_grp[row["source_id"]],
                    "proposed_split": sid_split[row["source_id"]],
                    "decision": "approved",
                    "reviewer_id": "unit_test_reviewer",
                    "comments": "synthetic fixture approval",
                })

            exp_m = s1c.build_experiment_manifest(manifests, review)
            self.assertTrue(exp_m["shared_evaluation"]["approved_for_evaluation"])
            self.assertTrue(exp_m["experiments"]["EXP-A"]["approved_for_training"])
            self.assertTrue(exp_m["experiments"]["EXP-B"]["approved_for_training"])

            res = s1c.export_approved_experiments(extracted, manifests, review, prepared)
            self.assertEqual(
                set(res["exported"]),
                {"shared_evaluation_v1", "lunar_manual_v1", "lunar_mixed_v1", "lunar_finetune_v1"},
            )
            self.assertTrue((prepared / "lunar_manual_v1/data.yaml").is_file())
            self.assertTrue((prepared / "lunar_manual_v1/approval_records.json").is_file())
            self.assertFalse((prepared / "shared_evaluation_v1/train").exists())

    def test_apollo17_sample_and_workspace_safeguards(self):
        apollo_dir = s1c.APOLLO17_DIR
        if not (apollo_dir / "validation_report.json").is_file():
            self.skipTest("Apollo 17 sample not acquired")
        val = json.loads((apollo_dir / "validation_report.json").read_text(encoding="utf-8"))
        meta = json.loads((apollo_dir / "metadata.json").read_text(encoding="utf-8"))
        self.assertTrue(val["valid"])
        self.assertTrue(val["native_resolutions_preserved"])
        self.assertFalse(val["dem_upsampled"])
        self.assertTrue(val["disjoint_from_bouldering2024"])
        self.assertEqual(meta["rasters"]["orthomosaic"]["pixel_size_m"], [0.6, 0.6])
        self.assertEqual(meta["rasters"]["dem"]["pixel_size_m"], [2.0, 2.0])
        self.assertEqual(meta["rasters"]["orthomosaic"]["width"], 840)
        self.assertEqual(meta["rasters"]["dem"]["width"], 252)

        # Ensure real workspace unreviewed export remains blocked
        res = s1c.export_approved_experiments()
        self.assertEqual(res["exported"], [])
        self.assertIn("shared_evaluation_v1", res["blocked"])


if __name__ == "__main__":
    unittest.main()
