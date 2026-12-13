"""FastAPI entrypoint for KerbauMorph AI backend (Phases 1 & 3: inference, persistence, reports)."""

from __future__ import annotations

import csv
import io
import json
import math
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal, Optional

from fastapi import FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from pydantic import ValidationError
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import func, or_, select
from sqlalchemy.orm import joinedload

from database import Buffalo, DatabaseManager, Measurement, MeasurementMetric
from morpho_engine import MorphoEngine
from report_pdf import generate_aruco_marker_pdf, generate_measurement_pdf
from schemas import (
    AnalyzeResponse,
    BuffaloInfo,
    BuffaloProfileResponse,
    CreateMeasurementInput,
    ErrorDetail,
    ErrorResponse,
    HealthResponse,
    HistorySummary,
    MeasurementListResponse,
    MeasurementMetricPayload,
    MeasurementRecord,
    PaginationMeta,
)


ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_env: str = "development"
    screening_model_path: str = "./models_store/best_screening_model.pt"
    seg_backend: str = "maskrcnn"
    yolo_model_path: str = "./models_store/yolov8n-seg.pt"
    score_thresh: float = 0.55
    dedup_iou_thresh: float = 0.70
    max_image_dim: int = 1024
    max_upload_mb: int = 15
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    database_url: str = "sqlite:///./kerbaumorph.db"
    upload_dir: str = "./uploads"


settings = Settings()
app_state: dict[str, object] = {}


def _get_engine() -> MorphoEngine:
    engine = app_state.get("engine")
    if not isinstance(engine, MorphoEngine):
        raise HTTPException(status_code=503, detail="Inference engine belum siap.")
    return engine


def _get_db() -> DatabaseManager:
    db = app_state.get("db")
    if not isinstance(db, DatabaseManager):
        raise HTTPException(status_code=503, detail="Basis data belum siap.")
    return db


def _get_upload_dir() -> Path:
    up = app_state.get("upload_dir")
    if isinstance(up, Path):
        up.mkdir(parents=True, exist_ok=True)
        return up
    p = Path(settings.upload_dir)
    p.mkdir(parents=True, exist_ok=True)
    return p


@asynccontextmanager
async def lifespan(app: FastAPI):
    upload_dir = Path(settings.upload_dir)
    upload_dir.mkdir(parents=True, exist_ok=True)

    db = DatabaseManager(settings.database_url)
    db.init_db()
    app_state["db"] = db
    app_state["upload_dir"] = upload_dir

    app_state["engine"] = MorphoEngine(
        screening_model_path=settings.screening_model_path,
        seg_backend=settings.seg_backend,
        yolo_model_path=settings.yolo_model_path,
        max_image_dim=settings.max_image_dim,
        dedup_iou_thresh=settings.dedup_iou_thresh,
    )
    yield
    db.dispose()
    app_state.clear()


app = FastAPI(
    title="KerbauMorph AI API",
    description="API Deteksi & Pengukuran Fitur Morfometrik Kerbau Rawa Berbasis DCNN",
    version="1.0.0",
    lifespan=lifespan,
)

cors_list = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(HTTPException)
async def http_exception_handler(_: Request, exc: HTTPException):
    if isinstance(exc.detail, dict) and "error" in exc.detail:
        return JSONResponse(status_code=exc.status_code, content=exc.detail)
    code = f"HTTP_{exc.status_code}"
    return JSONResponse(
        status_code=exc.status_code,
        content=ErrorResponse(error=ErrorDetail(code=code, message=str(exc.detail))).model_dump(),
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=422,
        content=ErrorResponse(
            error=ErrorDetail(
                code="VALIDATION_ERROR",
                message="Parameter permintaan tidak valid.",
                details=exc.errors(),
            )
        ).model_dump(),
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(_: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content=ErrorResponse(
            error=ErrorDetail(
                code="INTERNAL_ERROR",
                message="Terjadi kesalahan internal saat memproses permintaan.",
            )
        ).model_dump(),
    )


def _serialize_buffalo(b: Buffalo) -> BuffaloInfo:
    return BuffaloInfo(
        id=b.id,
        buffalo_code=b.buffalo_code,
        name=b.name,
        age_group=b.age_group,  # type: ignore[arg-type]
        sex=b.sex,  # type: ignore[arg-type]
        farm_location=b.farm_location,
        created_at=b.created_at.isoformat(),
    )


def _serialize_metrics(m: MeasurementMetric) -> MeasurementMetricPayload:
    return MeasurementMetricPayload(
        instance_index=m.instance_index,
        det_confidence=m.det_confidence,
        wh_px=m.wh_px,
        hh_px=m.hh_px,
        bl_px=m.bl_px,
        cd_px=m.cd_px,
        cc_proxy_px=m.cc_proxy_px,
        cbw_px=m.cbw_px,
        cbc_proxy_px=m.cbc_proxy_px,
        cw_px=m.cw_px,
        hw_px=m.hw_px,
        wh_cm=m.wh_cm,
        hh_cm=m.hh_cm,
        bl_cm=m.bl_cm,
        cd_cm=m.cd_cm,
        cc_proxy_cm=m.cc_proxy_cm,
        cbw_cm=m.cbw_cm,
        cbc_proxy_cm=m.cbc_proxy_cm,
        cw_cm=m.cw_cm,
        hw_cm=m.hw_cm,
        bl_to_wh=m.bl_to_wh,
        hh_to_wh=m.hh_to_wh,
        cd_to_wh=m.cd_to_wh,
        cc_proxy_to_wh=m.cc_proxy_to_wh,
        cbw_to_wh=m.cbw_to_wh,
        cbc_proxy_to_wh=m.cbc_proxy_to_wh,
        cw_to_hw=m.cw_to_hw,
        estimated_weight_kg=m.estimated_weight_kg,
        solidity=m.solidity,
        compactness=m.compactness,
        elongation_ratio=m.elongation_ratio,
        eccentricity=m.eccentricity,
        dorsal_curvature_idx=m.dorsal_curvature_idx,
        geometric_json=m.geometric_json,
        landmarks_json=m.landmarks_json,
    )


def _serialize_measurement(row: Measurement) -> MeasurementRecord:
    return MeasurementRecord(
        id=row.id,
        buffalo=_serialize_buffalo(row.buffalo) if row.buffalo else None,
        captured_at=row.captured_at.isoformat(),
        image_url=f"/api/v1/uploads/{row.image_path}" if row.image_path else None,
        annotated_image_url=f"/api/v1/uploads/{row.annotated_image_path}" if row.annotated_image_path else None,
        view_mode=row.view_mode,
        facing_dir=row.facing_dir,
        screening_category=row.screening_category,
        screening_confidence=row.screening_confidence,
        suitability_status=row.suitability_status,
        calibration_method=row.calibration_method,
        reference_cm=row.reference_cm,
        scale_cm_per_px=row.scale_cm_per_px,
        was_manually_adjusted=row.was_manually_adjusted,
        notes=row.notes,
        created_at=row.created_at.isoformat(),
        metrics=_serialize_metrics(row.metrics) if row.metrics else None,
    )


async def _save_upload_file(upload: Optional[UploadFile], prefix: str) -> Optional[str]:
    if upload is None:
        return None
    filename = upload.filename or f"{prefix}.jpg"
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=ErrorResponse(
                error=ErrorDetail(
                    code="UNSUPPORTED_MEDIA_TYPE",
                    message="Format file harus .jpg, .jpeg, .png, atau .webp.",
                )
            ).model_dump(),
        )
    max_bytes = settings.max_upload_mb * 1024 * 1024
    raw = await upload.read(max_bytes + 1)
    if len(raw) == 0:
        return None
    if len(raw) > max_bytes:
        raise HTTPException(
            status_code=413,
            detail=ErrorResponse(
                error=ErrorDetail(
                    code="FILE_TOO_LARGE",
                    message=f"Ukuran file melebihi batas maksimal {settings.max_upload_mb} MB.",
                )
            ).model_dump(),
        )
    safe_name = f"{prefix}_{uuid.uuid4().hex}{ext}"
    dest = _get_upload_dir() / safe_name
    dest.write_bytes(raw)
    return safe_name


def _parse_iso_datetime(raw: Optional[str]) -> datetime:
    if not raw:
        return datetime.now(timezone.utc)
    cleaned = raw.strip()
    if cleaned.endswith("Z"):
        cleaned = cleaned[:-1] + "+00:00"
    try:
        dt = datetime.fromisoformat(cleaned)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except ValueError:
        return datetime.now(timezone.utc)


def _compute_schaeffer_weight_kg(bl_cm: Optional[float], cc_proxy_cm: Optional[float]) -> Optional[float]:
    if bl_cm is None or cc_proxy_cm is None or bl_cm <= 0 or cc_proxy_cm <= 0:
        return None
    return round((cc_proxy_cm ** 2 * bl_cm) / 10815.0, 1)


@app.get("/", include_in_schema=False)
async def root():
    return {"service": "KerbauMorph AI API", "docs": "/docs", "health": "/api/v1/health"}


@app.get("/api/v1/health", response_model=HealthResponse)
async def health_check():
    engine = _get_engine()
    return HealthResponse(
        status="ok" if engine.screening_model is not None else "degraded",
        device=str(engine.device),
        cuda_available=engine.device.type == "cuda",
        screening_model_loaded=engine.screening_model is not None,
        screening_arch=engine.screening_arch,
        screening_classes=engine.screening_classes,
        segmentation_backend=engine.segmenter.name,
        segmentation_loaded=engine.segmenter.loaded,
    )


@app.post(
    "/api/v1/analyze",
    response_model=AnalyzeResponse,
    responses={
        400: {"model": ErrorResponse},
        413: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
    },
)
async def analyze_buffalo(
    file: UploadFile = File(...),
    view_mode: Literal["lateral", "dorsal", "auto"] = Form("auto"),
    score_thresh: float = Form(0.55),
    detect_aruco: bool = Form(False),
    aruco_size_cm: float = Form(20.0),
    aruco_dict: str = Form("DICT_4X4_50"),
):
    filename = file.filename or "upload.jpg"
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=ErrorResponse(
                error=ErrorDetail(
                    code="UNSUPPORTED_MEDIA_TYPE",
                    message="Format file harus .jpg, .jpeg, .png, atau .webp.",
                )
            ).model_dump(),
        )

    if not (0.1 <= score_thresh <= 0.99):
        raise HTTPException(
            status_code=422,
            detail=ErrorResponse(
                error=ErrorDetail(
                    code="INVALID_THRESHOLD",
                    message="score_thresh harus berada antara 0.10 dan 0.99.",
                )
            ).model_dump(),
        )

    if aruco_size_cm <= 0 or aruco_size_cm > 500:
        raise HTTPException(
            status_code=422,
            detail=ErrorResponse(
                error=ErrorDetail(
                    code="INVALID_ARUCO_SIZE",
                    message="aruco_size_cm harus lebih besar dari 0 dan maksimal 500 cm.",
                )
            ).model_dump(),
        )

    max_bytes = settings.max_upload_mb * 1024 * 1024
    raw_bytes = await file.read(max_bytes + 1)
    if len(raw_bytes) == 0:
        raise HTTPException(
            status_code=400,
            detail=ErrorResponse(error=ErrorDetail(code="EMPTY_FILE", message="File citra kosong.")).model_dump(),
        )
    if len(raw_bytes) > max_bytes:
        raise HTTPException(
            status_code=413,
            detail=ErrorResponse(
                error=ErrorDetail(
                    code="FILE_TOO_LARGE",
                    message=f"Ukuran file melebihi batas maksimal {settings.max_upload_mb} MB.",
                )
            ).model_dump(),
        )

    engine = _get_engine()
    try:
        return engine.analyze_image(
            image_bytes=raw_bytes,
            filename=filename,
            view_mode=view_mode,
            score_thresh=score_thresh,
            detect_aruco=detect_aruco,
            aruco_size_cm=aruco_size_cm,
            aruco_dict=aruco_dict,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=ErrorResponse(error=ErrorDetail(code="INVALID_IMAGE", message=str(exc))).model_dump(),
        ) from exc


@app.post("/api/v1/measurements", response_model=MeasurementRecord, status_code=201)
async def create_measurement(
    payload_json: str = Form(...),
    original_image: Optional[UploadFile] = File(None),
    annotated_image: Optional[UploadFile] = File(None),
):
    try:
        raw_payload = json.loads(payload_json)
        data = CreateMeasurementInput.model_validate(raw_payload)
    except (json.JSONDecodeError, ValidationError) as exc:
        raise HTTPException(
            status_code=422,
            detail=ErrorResponse(
                error=ErrorDetail(code="VALIDATION_ERROR", message="Format payload pengukuran tidak valid.", details=str(exc))
            ).model_dump(),
        ) from exc

    orig_name = await _save_upload_file(original_image, "orig")
    ann_name = await _save_upload_file(annotated_image, "annot")

    db = _get_db()
    with db.SessionLocal() as session:
        buffalo_obj: Optional[Buffalo] = None
        code_clean = data.buffalo_code.strip().upper() if data.buffalo_code and data.buffalo_code.strip() else None
        if code_clean:
            buffalo_obj = session.scalar(select(Buffalo).where(Buffalo.buffalo_code == code_clean))
            if buffalo_obj is None:
                buffalo_obj = Buffalo(
                    buffalo_code=code_clean,
                    name=data.buffalo_name.strip() if data.buffalo_name else None,
                    age_group=data.age_group,
                    sex=data.sex,
                    farm_location=data.farm_location.strip() if data.farm_location else None,
                )
                session.add(buffalo_obj)
                session.flush()
            else:
                if data.buffalo_name and data.buffalo_name.strip():
                    buffalo_obj.name = data.buffalo_name.strip()
                if data.farm_location and data.farm_location.strip():
                    buffalo_obj.farm_location = data.farm_location.strip()
                if data.age_group != "unknown":
                    buffalo_obj.age_group = data.age_group
                if data.sex != "unknown":
                    buffalo_obj.sex = data.sex

        scale = data.scale_cm_per_px if (data.scale_cm_per_px and data.scale_cm_per_px > 0) else None
        mp = data.metrics

        def to_cm(px_val: Optional[float], cm_val: Optional[float]) -> Optional[float]:
            if cm_val is not None:
                return round(cm_val, 2)
            if scale is not None and px_val is not None:
                return round(px_val * scale, 2)
            return None

        wh_cm = to_cm(mp.wh_px, mp.wh_cm)
        hh_cm = to_cm(mp.hh_px, mp.hh_cm)
        bl_cm = to_cm(mp.bl_px, mp.bl_cm)
        cd_cm = to_cm(mp.cd_px, mp.cd_cm)
        cc_cm = to_cm(mp.cc_proxy_px, mp.cc_proxy_cm)
        cbw_cm = to_cm(mp.cbw_px, mp.cbw_cm)
        cbc_cm = to_cm(mp.cbc_proxy_px, mp.cbc_proxy_cm)
        cw_cm = to_cm(mp.cw_px, mp.cw_cm)
        hw_cm = to_cm(mp.hw_px, mp.hw_cm)

        bw_est = mp.estimated_weight_kg
        if bw_est is None and data.view_mode == "lateral" and scale is not None:
            bw_est = _compute_schaeffer_weight_kg(bl_cm, cc_cm)

        measurement = Measurement(
            buffalo_id=buffalo_obj.id if buffalo_obj else None,
            captured_at=_parse_iso_datetime(data.captured_at),
            image_path=orig_name,
            annotated_image_path=ann_name,
            view_mode=data.view_mode,
            facing_dir=data.facing_dir,
            screening_category=data.screening_category,
            screening_confidence=data.screening_confidence,
            suitability_status=data.suitability_status,
            calibration_method=data.calibration_method,
            reference_cm=data.reference_cm,
            scale_cm_per_px=scale,
            was_manually_adjusted=data.was_manually_adjusted,
            notes=data.notes.strip() if data.notes else None,
        )
        session.add(measurement)
        session.flush()

        metric_row = MeasurementMetric(
            measurement_id=measurement.id,
            instance_index=mp.instance_index,
            det_confidence=mp.det_confidence,
            wh_px=mp.wh_px,
            hh_px=mp.hh_px,
            bl_px=mp.bl_px,
            cd_px=mp.cd_px,
            cc_proxy_px=mp.cc_proxy_px,
            cbw_px=mp.cbw_px,
            cbc_proxy_px=mp.cbc_proxy_px,
            cw_px=mp.cw_px,
            hw_px=mp.hw_px,
            wh_cm=wh_cm,
            hh_cm=hh_cm,
            bl_cm=bl_cm,
            cd_cm=cd_cm,
            cc_proxy_cm=cc_cm,
            cbw_cm=cbw_cm,
            cbc_proxy_cm=cbc_cm,
            cw_cm=cw_cm,
            hw_cm=hw_cm,
            bl_to_wh=mp.bl_to_wh,
            hh_to_wh=mp.hh_to_wh,
            cd_to_wh=mp.cd_to_wh,
            cc_proxy_to_wh=mp.cc_proxy_to_wh,
            cbw_to_wh=mp.cbw_to_wh,
            cbc_proxy_to_wh=mp.cbc_proxy_to_wh,
            cw_to_hw=mp.cw_to_hw,
            estimated_weight_kg=bw_est,
            solidity=mp.solidity,
            compactness=mp.compactness,
            elongation_ratio=mp.elongation_ratio,
            eccentricity=mp.eccentricity,
            dorsal_curvature_idx=mp.dorsal_curvature_idx,
            geometric_json=mp.geometric_json,
            landmarks_json=mp.landmarks_json,
        )
        session.add(metric_row)
        session.commit()

        saved = session.scalar(
            select(Measurement)
            .options(joinedload(Measurement.buffalo), joinedload(Measurement.metrics))
            .where(Measurement.id == measurement.id)
        )
        assert saved is not None
        return _serialize_measurement(saved)


@app.get("/api/v1/measurements", response_model=MeasurementListResponse)
async def list_measurements(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    q: Optional[str] = Query(None),
    view_mode: Optional[Literal["lateral", "dorsal"]] = Query(None),
    suitability_status: Optional[Literal["suitable", "warning", "not_recommended", "unavailable"]] = Query(None),
    buffalo_code: Optional[str] = Query(None),
):
    db = _get_db()
    with db.SessionLocal() as session:
        stmt = (
            select(Measurement)
            .outerjoin(Buffalo, Measurement.buffalo_id == Buffalo.id)
            .options(joinedload(Measurement.buffalo), joinedload(Measurement.metrics))
        )
        if view_mode:
            stmt = stmt.where(Measurement.view_mode == view_mode)
        if suitability_status:
            stmt = stmt.where(Measurement.suitability_status == suitability_status)
        if buffalo_code:
            stmt = stmt.where(func.upper(Buffalo.buffalo_code) == buffalo_code.strip().upper())
        if q and q.strip():
            like = f"%{q.strip()}%"
            stmt = stmt.where(
                or_(
                    Buffalo.buffalo_code.ilike(like),
                    Buffalo.name.ilike(like),
                    Buffalo.farm_location.ilike(like),
                    Measurement.notes.ilike(like),
                )
            )

        all_matching = session.scalars(stmt.order_by(Measurement.captured_at.desc(), Measurement.id.desc())).all()
        total_items = len(all_matching)
        total_pages = max(1, math.ceil(total_items / page_size))
        start = (page - 1) * page_size
        page_rows = all_matching[start : start + page_size]

        total_measurements = session.scalar(select(func.count(Measurement.id))) or 0
        total_buffaloes = session.scalar(select(func.count(Buffalo.id))) or 0
        avg_bl_wh_raw = session.scalar(
            select(func.avg(MeasurementMetric.bl_to_wh))
            .join(Measurement, MeasurementMetric.measurement_id == Measurement.id)
            .where(Measurement.view_mode == "lateral", MeasurementMetric.bl_to_wh.is_not(None))
        )
        avg_wh_cm_raw = session.scalar(
            select(func.avg(MeasurementMetric.wh_cm))
            .join(Measurement, MeasurementMetric.measurement_id == Measurement.id)
            .where(Measurement.view_mode == "lateral", MeasurementMetric.wh_cm.is_not(None))
        )

        return MeasurementListResponse(
            items=[_serialize_measurement(r) for r in page_rows],
            pagination=PaginationMeta(
                page=page,
                page_size=page_size,
                total_items=total_items,
                total_pages=total_pages,
            ),
            summary=HistorySummary(
                total_measurements=int(total_measurements),
                total_buffaloes=int(total_buffaloes),
                avg_bl_to_wh=round(float(avg_bl_wh_raw), 4) if avg_bl_wh_raw is not None else None,
                avg_wh_cm=round(float(avg_wh_cm_raw), 1) if avg_wh_cm_raw is not None else None,
            ),
        )


@app.get("/api/v1/measurements/export")
async def export_measurements_csv(
    format: Literal["csv"] = Query("csv"),
    view_mode: Optional[Literal["lateral", "dorsal"]] = Query(None),
    buffalo_code: Optional[str] = Query(None),
    ids: Optional[str] = Query(None, description="Comma-separated measurement IDs"),
):
    db = _get_db()
    with db.SessionLocal() as session:
        stmt = (
            select(Measurement)
            .outerjoin(Buffalo, Measurement.buffalo_id == Buffalo.id)
            .options(joinedload(Measurement.buffalo), joinedload(Measurement.metrics))
        )
        if view_mode:
            stmt = stmt.where(Measurement.view_mode == view_mode)
        if buffalo_code:
            stmt = stmt.where(func.upper(Buffalo.buffalo_code) == buffalo_code.strip().upper())
        if ids:
            id_list = [int(x) for x in ids.split(",") if x.strip().isdigit()]
            if id_list:
                stmt = stmt.where(Measurement.id.in_(id_list))

        rows = session.scalars(stmt.order_by(Measurement.captured_at.desc(), Measurement.id.desc())).all()

    out = io.StringIO()
    out.write("\ufeff")
    writer = csv.writer(out)
    writer.writerow(
        [
            "measurement_id",
            "captured_at",
            "buffalo_code",
            "buffalo_name",
            "age_group",
            "sex",
            "farm_location",
            "view_mode",
            "facing_dir",
            "screening_category",
            "screening_confidence",
            "suitability_status",
            "calibration_method",
            "scale_cm_per_px",
            "was_manually_adjusted",
            "WH_px",
            "HH_px",
            "BL_px",
            "CD_px",
            "CC_proxy_px",
            "CBW_px",
            "CBC_proxy_px",
            "CW_px",
            "HW_px",
            "WH_cm",
            "HH_cm",
            "BL_cm",
            "CD_cm",
            "CC_proxy_cm",
            "CBW_cm",
            "CBC_proxy_cm",
            "CW_cm",
            "HW_cm",
            "BL_to_WH",
            "HH_to_WH",
            "CD_to_WH",
            "CC_proxy_to_WH",
            "CBW_to_WH",
            "CBC_proxy_to_WH",
            "CW_to_HW",
            "estimated_weight_kg_2d",
            "solidity",
            "compactness",
            "elongation_ratio",
            "notes",
        ]
    )

    for r in rows:
        b = r.buffalo
        m = r.metrics
        writer.writerow(
            [
                r.id,
                r.captured_at.isoformat(),
                b.buffalo_code if b else "",
                b.name if b and b.name else "",
                b.age_group if b else "",
                b.sex if b else "",
                b.farm_location if b and b.farm_location else "",
                r.view_mode,
                r.facing_dir or "",
                r.screening_category,
                r.screening_confidence,
                r.suitability_status,
                r.calibration_method,
                r.scale_cm_per_px if r.scale_cm_per_px is not None else "",
                int(r.was_manually_adjusted),
                m.wh_px if m else "",
                m.hh_px if m else "",
                m.bl_px if m else "",
                m.cd_px if m else "",
                m.cc_proxy_px if m else "",
                m.cbw_px if m else "",
                m.cbc_proxy_px if m else "",
                m.cw_px if m else "",
                m.hw_px if m else "",
                m.wh_cm if m else "",
                m.hh_cm if m else "",
                m.bl_cm if m else "",
                m.cd_cm if m else "",
                m.cc_proxy_cm if m else "",
                m.cbw_cm if m else "",
                m.cbc_proxy_cm if m else "",
                m.cw_cm if m else "",
                m.hw_cm if m else "",
                m.bl_to_wh if m else "",
                m.hh_to_wh if m else "",
                m.cd_to_wh if m else "",
                m.cc_proxy_to_wh if m else "",
                m.cbw_to_wh if m else "",
                m.cbc_proxy_to_wh if m else "",
                m.cw_to_hw if m else "",
                m.estimated_weight_kg if m else "",
                m.solidity if m else "",
                m.compactness if m else "",
                m.elongation_ratio if m else "",
                r.notes or "",
            ]
        )

    filename = f"kerbaumorph_export_{datetime.now().strftime('%Y%m%d_%H%M%S')}.csv"
    return Response(
        content=out.getvalue().encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@app.get("/api/v1/measurements/{measurement_id}", response_model=MeasurementRecord)
async def get_measurement(measurement_id: int):
    db = _get_db()
    with db.SessionLocal() as session:
        row = session.scalar(
            select(Measurement)
            .options(joinedload(Measurement.buffalo), joinedload(Measurement.metrics))
            .where(Measurement.id == measurement_id)
        )
        if row is None:
            raise HTTPException(
                status_code=404,
                detail=ErrorResponse(error=ErrorDetail(code="NOT_FOUND", message="Data pengukuran tidak ditemukan.")).model_dump(),
            )
        return _serialize_measurement(row)


@app.delete("/api/v1/measurements/{measurement_id}", status_code=204)
async def delete_measurement(measurement_id: int):
    db = _get_db()
    upload_dir = _get_upload_dir()
    with db.SessionLocal() as session:
        row = session.scalar(select(Measurement).where(Measurement.id == measurement_id))
        if row is None:
            raise HTTPException(
                status_code=404,
                detail=ErrorResponse(error=ErrorDetail(code="NOT_FOUND", message="Data pengukuran tidak ditemukan.")).model_dump(),
            )
        files_to_remove = [p for p in (row.image_path, row.annotated_image_path) if p]
        session.delete(row)
        session.commit()

    for fname in files_to_remove:
        target = upload_dir / Path(fname).name
        if target.exists() and target.is_file():
            target.unlink(missing_ok=True)
    return Response(status_code=204)


@app.get("/api/v1/measurements/{measurement_id}/report")
async def download_measurement_report(measurement_id: int):
    db = _get_db()
    upload_dir = _get_upload_dir()
    with db.SessionLocal() as session:
        row = session.scalar(
            select(Measurement)
            .options(joinedload(Measurement.buffalo), joinedload(Measurement.metrics))
            .where(Measurement.id == measurement_id)
        )
        if row is None:
            raise HTTPException(
                status_code=404,
                detail=ErrorResponse(error=ErrorDetail(code="NOT_FOUND", message="Data pengukuran tidak ditemukan.")).model_dump(),
            )
        record_dict = _serialize_measurement(row).model_dump()
        orig_path = (upload_dir / Path(row.image_path).name) if row.image_path else None
        ann_path = (upload_dir / Path(row.annotated_image_path).name) if row.annotated_image_path else None

    logo_path = Path(__file__).resolve().parent / "assets" / "logo-mark.png"
    pdf_bytes = generate_measurement_pdf(
        record=record_dict,
        original_img_path=orig_path,
        annotated_img_path=ann_path,
        logo_path=logo_path if logo_path.exists() else None,
    )
    code_slug = (record_dict.get("buffalo") or {}).get("buffalo_code") or f"sesi_{measurement_id}"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="kerbaumorph_laporan_{code_slug}_{measurement_id}.pdf"'},
    )


@app.get("/api/v1/buffaloes/{code}", response_model=BuffaloProfileResponse)
async def get_buffalo_profile(code: str):
    db = _get_db()
    with db.SessionLocal() as session:
        buffalo = session.scalar(select(Buffalo).where(func.upper(Buffalo.buffalo_code) == code.strip().upper()))
        if buffalo is None:
            raise HTTPException(
                status_code=404,
                detail=ErrorResponse(
                    error=ErrorDetail(code="NOT_FOUND", message=f"Profil kerbau '{code}' tidak ditemukan.")
                ).model_dump(),
            )
        rows = session.scalars(
            select(Measurement)
            .options(joinedload(Measurement.buffalo), joinedload(Measurement.metrics))
            .where(Measurement.buffalo_id == buffalo.id)
            .order_by(Measurement.captured_at.asc(), Measurement.id.asc())
        ).all()
        return BuffaloProfileResponse(
            buffalo=_serialize_buffalo(buffalo),
            session_count=len(rows),
            measurements=[_serialize_measurement(r) for r in rows],
        )


@app.get("/api/v1/guide/aruco-pdf")
async def download_aruco_guide_pdf(
    marker_id: int = Query(0, ge=0, le=49),
    size_cm: float = Query(20.0, ge=5.0, le=20.0),
):
    logo_path = Path(__file__).resolve().parent / "assets" / "logo-mark.png"
    pdf_bytes = generate_aruco_marker_pdf(
        marker_id=marker_id,
        size_cm=size_cm,
        dict_name="DICT_4X4_50",
        logo_path=logo_path if logo_path.exists() else None,
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="KerbauMorph_ArUco_DICT4X4_ID{marker_id}_{int(size_cm)}cm.pdf"'
        },
    )


@app.get("/api/v1/uploads/{filename}")
async def get_uploaded_image(filename: str):
    safe = Path(filename).name
    if safe != filename or ".." in filename:
        raise HTTPException(status_code=400, detail="Nama berkas tidak valid.")
    target = _get_upload_dir() / safe
    if not target.exists() or not target.is_file():
        raise HTTPException(status_code=404, detail="Berkas gambar tidak ditemukan.")
    return FileResponse(target)
