"""Phase 3 backend tests: SQLite persistence, CRUD, buffalo profile, CSV export, and PDF reports."""

from __future__ import annotations

import csv
import io
import json
from pathlib import Path

import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image

import main
from database import DatabaseManager


@pytest.fixture()
def isolated_client(tmp_path: Path):
    """Run FastAPI CRUD & report endpoints against an isolated temp DB without loading Mask R-CNN."""
    db_file = tmp_path / "test_kerbau.db"
    upload_dir = tmp_path / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)

    db = DatabaseManager(f"sqlite:///{db_file.as_posix()}")
    db.init_db()

    prev_state = dict(main.app_state)
    main.app_state["db"] = db
    main.app_state["upload_dir"] = upload_dir

    client = TestClient(main.app)
    try:
        yield client, upload_dir
    finally:
        db.dispose()
        main.app_state.clear()
        main.app_state.update(prev_state)


def _dummy_jpeg() -> bytes:
    buf = io.BytesIO()
    img = Image.fromarray(np.full((320, 480, 3), 120, dtype=np.uint8))
    img.save(buf, format="JPEG", quality=85)
    return buf.getvalue()


def test_crud_buffalo_profile_csv_pdf_and_delete(isolated_client):
    client, upload_dir = isolated_client

    # 1. Initially empty history
    res_empty = client.get("/api/v1/measurements")
    assert res_empty.status_code == 200
    body_empty = res_empty.json()
    assert body_empty["items"] == []
    assert body_empty["summary"]["total_measurements"] == 0

    # 2. Save first calibrated lateral session for KRB-014
    payload_1 = {
        "buffalo_code": "krb-014",
        "buffalo_name": "Si Rawa",
        "age_group": "adult",
        "sex": "female",
        "farm_location": "Kalang Rawa Hulu Sungai Utara",
        "captured_at": "2026-10-01T08:00:00Z",
        "view_mode": "lateral",
        "facing_dir": "right",
        "screening_category": "clear_small_group",
        "screening_confidence": 0.985,
        "suitability_status": "suitable",
        "calibration_method": "manual_2click",
        "reference_cm": 100.0,
        "scale_cm_per_px": 0.34,
        "was_manually_adjusted": True,
        "notes": "Pengukuran awal musim hujan",
        "metrics": {
            "instance_index": 1,
            "det_confidence": 0.992,
            "wh_px": 360.0,
            "hh_px": 355.0,
            "bl_px": 380.0,
            "cd_px": 210.0,
            "cc_proxy_px": 536.0,
            "cbw_px": 34.0,
            "cbc_proxy_px": 106.8,
            "bl_to_wh": 1.0556,
            "hh_to_wh": 0.9861,
            "cd_to_wh": 0.5833,
            "cc_proxy_to_wh": 1.4889,
            "cbw_to_wh": 0.0944,
            "cbc_proxy_to_wh": 0.2967,
            "solidity": 0.84,
            "compactness": 0.41,
            "elongation_ratio": 1.54,
            "eccentricity": 0.76,
            "landmarks_json": json.dumps(
                {
                    "anatomical_lines": {
                        "WH": [[180, 60], [180, 300]],
                        "HH": [[320, 65], [320, 295]],
                        "BL": [[150, 140], [340, 130]],
                        "CD": [[220, 70], [220, 210]],
                        "CBW": [[168, 260], [192, 260]],
                    }
                }
            ),
        },
    }

    res_create = client.post(
        "/api/v1/measurements",
        data={"payload_json": json.dumps(payload_1)},
        files={"original_image": ("kerbau_1.jpg", _dummy_jpeg(), "image/jpeg")},
    )
    assert res_create.status_code == 201
    created = res_create.json()
    m1_id = created["id"]
    assert created["buffalo"]["buffalo_code"] == "KRB-014"
    assert created["was_manually_adjusted"] is True
    assert created["metrics"]["wh_cm"] == round(360.0 * 0.34, 2)
    expected_bw = round(((536.0 * 0.34) ** 2 * (380.0 * 0.34)) / 10815.0, 1)
    assert abs(created["metrics"]["estimated_weight_kg"] - expected_bw) <= 0.2
    assert created["image_url"].startswith("/api/v1/uploads/orig_")

    # Verify uploaded image endpoint
    img_res = client.get(created["image_url"])
    assert img_res.status_code == 200
    assert img_res.headers["content-type"].startswith("image/")

    # 3. Save second session for KRB-014
    payload_2 = dict(payload_1)
    payload_2["captured_at"] = "2026-12-01T08:00:00Z"
    payload_2["metrics"] = dict(payload_1["metrics"])
    payload_2["metrics"]["wh_px"] = 372.0
    res_create_2 = client.post(
        "/api/v1/measurements",
        data={"payload_json": json.dumps(payload_2)},
    )
    assert res_create_2.status_code == 201

    # 4. List & filter
    res_list = client.get("/api/v1/measurements", params={"q": "KRB-014", "view_mode": "lateral"})
    assert res_list.status_code == 200
    list_body = res_list.json()
    assert list_body["pagination"]["total_items"] == 2
    assert list_body["summary"]["total_buffaloes"] == 1
    assert list_body["summary"]["avg_wh_cm"] is not None

    # 5. Buffalo profile trend endpoint
    res_prof = client.get("/api/v1/buffaloes/krb-014")
    assert res_prof.status_code == 200
    prof = res_prof.json()
    assert prof["session_count"] == 2
    assert prof["measurements"][0]["captured_at"] < prof["measurements"][1]["captured_at"]

    # 6. CSV export
    res_csv = client.get("/api/v1/measurements/export", params={"format": "csv"})
    assert res_csv.status_code == 200
    rows = list(csv.DictReader(io.StringIO(res_csv.content.decode("utf-8-sig"))))
    assert len(rows) == 2
    assert rows[0]["buffalo_code"] == "KRB-014"

    # 7. Measurement PDF report
    res_pdf = client.get(f"/api/v1/measurements/{m1_id}/report")
    assert res_pdf.status_code == 200
    assert res_pdf.headers["content-type"] == "application/pdf"
    assert res_pdf.content.startswith(b"%PDF-")
    assert len(res_pdf.content) > 2000

    # 8. Printable ArUco PDF guide
    res_aruco = client.get("/api/v1/guide/aruco-pdf", params={"marker_id": 0, "size_cm": 20.0})
    assert res_aruco.status_code == 200
    assert res_aruco.headers["content-type"] == "application/pdf"
    assert res_aruco.content.startswith(b"%PDF-")
    assert len(res_aruco.content) > 2000

    # 9. Delete removes DB record and uploaded image file
    saved_filename = created["image_url"].rsplit("/", 1)[-1]
    assert (upload_dir / saved_filename).exists()
    res_del = client.delete(f"/api/v1/measurements/{m1_id}")
    assert res_del.status_code == 204
    assert not (upload_dir / saved_filename).exists()
    assert client.get(f"/api/v1/measurements/{m1_id}").status_code == 404
