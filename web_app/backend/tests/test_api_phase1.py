"""Phase 1 integration and accuracy tests for KerbauMorph AI FastAPI backend."""

from __future__ import annotations

import csv
import io
from pathlib import Path
from typing import Dict, Tuple

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from main import app


PROJECT_ROOT = Path(__file__).resolve().parents[3]
DATASET_IMAGES = PROJECT_ROOT / "dataset_kerbau_rawa_curated" / "images"
COLAB_INSTANCES_CSV = (
    PROJECT_ROOT / "hasil_eksperimen_jurnal_v2" / "tables" / "morphometric_features_instances.csv"
)

requires_local_dataset = pytest.mark.skipif(
    not DATASET_IMAGES.exists() or not COLAB_INSTANCES_CSV.exists(),
    reason="Local raw dataset images are excluded from Git repository.",
)


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as tc:
        yield tc


@pytest.fixture(scope="module")
def colab_top_instances() -> Dict[str, dict]:
    """Load top-confidence Colab instance row per filename for numerical parity checks."""
    by_file: Dict[str, dict] = {}
    with open(COLAB_INSTANCES_CSV, encoding="utf-8") as fp:
        for row in csv.DictReader(fp):
            fname = row["filename"]
            conf = float(row["det_confidence"])
            if fname not in by_file or conf > float(by_file[fname]["det_confidence"]):
                by_file[fname] = row
    return by_file


def _post_image(client: TestClient, img_path: Path, **form_data):
    with open(img_path, "rb") as fp:
        files = {"file": (img_path.name, fp, "image/jpeg")}
        return client.post("/api/v1/analyze", files=files, data=form_data)


def test_health_endpoint(client: TestClient):
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["screening_model_loaded"] is True
    assert body["screening_arch"] == "DenseNet121"
    assert body["segmentation_loaded"] is True
    assert body["segmentation_backend"] == "Mask R-CNN ResNet50-FPN v2"


def test_analyze_validation_errors(client: TestClient):
    # Unsupported extension
    res_ext = client.post(
        "/api/v1/analyze",
        files={"file": ("notes.txt", b"hello", "text/plain")},
    )
    assert res_ext.status_code == 400
    assert res_ext.json()["error"]["code"] == "UNSUPPORTED_MEDIA_TYPE"

    # Empty image
    res_empty = client.post(
        "/api/v1/analyze",
        files={"file": ("empty.jpg", b"", "image/jpeg")},
    )
    assert res_empty.status_code == 400
    assert res_empty.json()["error"]["code"] == "EMPTY_FILE"

    # Corrupt image bytes
    res_corrupt = client.post(
        "/api/v1/analyze",
        files={"file": ("broken.jpg", b"not-a-valid-jpeg", "image/jpeg")},
    )
    assert res_corrupt.status_code == 400
    assert res_corrupt.json()["error"]["code"] == "INVALID_IMAGE"

    # Invalid score_thresh
    res_thresh = client.post(
        "/api/v1/analyze",
        files={"file": ("dummy.jpg", b"123", "image/jpeg")},
        data={"score_thresh": "1.5"},
    )
    assert res_thresh.status_code == 422
    assert res_thresh.json()["error"]["code"] == "INVALID_THRESHOLD"


def test_aruco_calibration_synthetic(client: TestClient):
    d = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_4X4_50)
    marker = cv2.aruco.generateImageMarker(d, 7, 160)
    canvas = np.full((480, 640, 3), 240, dtype=np.uint8)
    canvas[100:260, 120:280] = cv2.cvtColor(marker, cv2.COLOR_GRAY2RGB)

    buf = io.BytesIO()
    Image.fromarray(canvas).save(buf, format="PNG")
    buf.seek(0)

    res = client.post(
        "/api/v1/analyze",
        files={"file": ("aruco_test.png", buf, "image/png")},
        data={"detect_aruco": "true", "aruco_size_cm": "20.0"},
    )
    assert res.status_code == 200
    cal = res.json()["calibration"]
    assert cal["method"] == "aruco"
    assert cal["detected"] is True
    assert cal["marker_id"] == 7
    assert cal["reference_cm"] == 20.0
    # 159-160 px marker -> ~0.125 cm/px
    assert abs(cal["scale_cm_per_px"] - (20.0 / 159.0)) < 0.005


@requires_local_dataset
@pytest.mark.parametrize(
    "filename,expected_facing",
    [
        ("Gambar 32.jpg", "right"),
        ("Gambar 84.jpg", "right"),
        ("Gambar 85.jpg", "right"),
        ("Gambar 107.JPG", "left"),
        ("Gambar 237.jpg", "right"),
        ("Gambar 297.jpg", "right"),
    ],
)
def test_lateral_samples_and_facing_dir_fix(
    client: TestClient,
    colab_top_instances: Dict[str, dict],
    filename: str,
    expected_facing: str,
):
    img_path = DATASET_IMAGES / filename
    res = _post_image(client, img_path, view_mode="lateral")
    assert res.status_code == 200
    data = res.json()

    assert data["image_meta"]["effective_view_mode"] == "lateral"
    assert len(data["instances"]) >= 1

    primary = data["instances"][0]
    assert primary["facing_dir"] == expected_facing
    assert primary["alternate_lateral"] is not None
    assert primary["alternate_lateral"]["facing_dir"] != expected_facing
    assert len(primary["contour_polygon"]) >= 8

    # Check numerical parity against Colab v2 GPU output (allowing <= 1.5 px / 0.5% cross-runtime float variance)
    ref = colab_top_instances[filename]
    if ref["facing_dir"] == expected_facing:
        for key_api, key_csv in [("WH", "WH_px"), ("HH", "HH_px"), ("BL", "BL_px"), ("CD", "CD_px"), ("CBW", "CBW_px")]:
            val_api = primary["anatomical_px"][key_api]
            val_csv = float(ref[key_csv])
            abs_err = abs(val_api - val_csv)
            rel_err = abs_err / max(val_csv, 1e-6)
            assert abs_err <= 1.5 or rel_err < 0.005, f"{filename} {key_api}: api={val_api} vs colab={val_csv}"


@requires_local_dataset
@pytest.mark.parametrize("filename", ["Gambar 9.jpg", "Gambar 119.jpg", "Gambar 244.jpg"])
def test_dorsal_samples(client: TestClient, colab_top_instances: Dict[str, dict], filename: str):
    res = _post_image(client, DATASET_IMAGES / filename, view_mode="dorsal")
    assert res.status_code == 200
    data = res.json()

    assert data["image_meta"]["effective_view_mode"] == "dorsal"
    assert len(data["instances"]) >= 1
    primary = data["instances"][0]
    assert primary["dorsal_lines"] is not None
    assert primary["anatomical_px"]["CW"] is not None
    assert primary["anatomical_px"]["HW"] is not None
    assert primary["anatomical_ratios"]["CW_to_HW"] is not None

    ref = colab_top_instances[filename]
    for key_api, key_csv in [("CW", "CW_px"), ("HW", "HW_px")]:
        val_api = primary["anatomical_px"][key_api]
        val_csv = float(ref[key_csv])
        abs_err = abs(val_api - val_csv)
        rel_err = abs_err / max(val_csv, 1e-6)
        assert abs_err <= 1.5 or rel_err < 0.005, f"{filename} {key_api}: api={val_api} vs colab={val_csv}"


@requires_local_dataset
@pytest.mark.parametrize("filename", ["Gambar 11.jpg", "Gambar 136.jpg", "Gambar 1.jpg"])
def test_occlusion_and_herd_screening_warnings(client: TestClient, filename: str):
    res = _post_image(client, DATASET_IMAGES / filename, view_mode="auto")
    assert res.status_code == 200
    data = res.json()
    screening = data["screening"]
    assert screening["predicted_category"] in {"herd_wide", "occluded_fence", "closeup_partial", "clear_small_group"}
    assert screening["suitability_status"] in {"warning", "not_recommended"}
    assert len(data["instances"]) >= 1
