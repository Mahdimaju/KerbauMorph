"""FastAPI entrypoint for KerbauMorph AI backend (Phase 1: health & analyze)."""

from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic_settings import BaseSettings, SettingsConfigDict

from morpho_engine import MorphoEngine
from schemas import AnalyzeResponse, ErrorDetail, ErrorResponse, HealthResponse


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


settings = Settings()
engine_holder: dict[str, MorphoEngine] = {}


@asynccontextmanager
async def lifespan(app: FastAPI):
    engine_holder["engine"] = MorphoEngine(
        screening_model_path=settings.screening_model_path,
        seg_backend=settings.seg_backend,
        yolo_model_path=settings.yolo_model_path,
        max_image_dim=settings.max_image_dim,
        dedup_iou_thresh=settings.dedup_iou_thresh,
    )
    yield
    engine_holder.clear()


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


def _get_engine() -> MorphoEngine:
    engine = engine_holder.get("engine")
    if engine is None:
        raise HTTPException(status_code=503, detail="Inference engine belum siap.")
    return engine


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
            detail=ErrorResponse(
                error=ErrorDetail(code="EMPTY_FILE", message="File citra kosong.")
            ).model_dump(),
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
            detail=ErrorResponse(
                error=ErrorDetail(code="INVALID_IMAGE", message=str(exc))
            ).model_dump(),
        ) from exc
