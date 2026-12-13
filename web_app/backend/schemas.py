"""Pydantic v2 API contracts for KerbauMorph AI FastAPI backend."""

from typing import Dict, List, Literal, Optional, Tuple
from pydantic import BaseModel, Field


Point2D = Tuple[int, int]
LineSegment = Tuple[Point2D, Point2D]


class ErrorDetail(BaseModel):
    code: str
    message: str
    details: Optional[object] = None


class ErrorResponse(BaseModel):
    error: ErrorDetail


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    device: str
    cuda_available: bool
    screening_model_loaded: bool
    screening_arch: Optional[str] = None
    screening_classes: List[str] = Field(default_factory=list)
    segmentation_backend: str
    segmentation_loaded: bool
    version: str = "1.0.0"


class ImageMeta(BaseModel):
    width: int
    height: int
    original_width: int
    original_height: int
    view_mode: Literal["lateral", "dorsal", "auto"]
    effective_view_mode: Literal["lateral", "dorsal"]
    filename: Optional[str] = None


class ScreeningResult(BaseModel):
    predicted_category: str
    confidence: float
    probabilities: Dict[str, float] = Field(default_factory=dict)
    suitability_status: Literal["suitable", "warning", "not_recommended", "unavailable"]
    message: str
    recommendation: str


class CalibrationResult(BaseModel):
    method: Literal["none", "aruco", "manual_2click"]
    detected: bool
    marker_id: Optional[int] = None
    reference_cm: Optional[float] = None
    marker_px_size: Optional[float] = None
    scale_cm_per_px: Optional[float] = None
    marker_corners: Optional[List[List[float]]] = None
    dictionary_used: Optional[str] = None


class AnatomicalMetricsPx(BaseModel):
    WH: float
    HH: float
    BL: float
    CD: float
    CC_proxy: float
    CBW: float
    CBC_proxy: float
    CW: Optional[float] = None
    HW: Optional[float] = None


class AnatomicalRatios(BaseModel):
    BL_to_WH: float
    HH_to_WH: float
    CD_to_WH: float
    CC_proxy_to_WH: float
    CBW_to_WH: float
    CBC_proxy_to_WH: float
    CW_to_HW: Optional[float] = None


class AnatomicalLines(BaseModel):
    WH: LineSegment
    HH: LineSegment
    BL: LineSegment
    CD: LineSegment
    CBW: LineSegment


class DorsalLines(BaseModel):
    CW: LineSegment
    HW: LineSegment


class AlternateLateralVariant(BaseModel):
    """Precomputed lateral extraction for the opposite facing direction (instant UI flip)."""
    facing_dir: Literal["left", "right"]
    anatomical_px: AnatomicalMetricsPx
    anatomical_ratios: AnatomicalRatios
    anatomical_lines: AnatomicalLines


class GeometricFeatures(BaseModel):
    area_px: float
    area_img_frac: float
    perimeter_px: float
    major_axis_px: float
    minor_axis_px: float
    bbox_aspect_ratio: float
    elongation_ratio: float
    ellipse_axis_ratio: float
    eccentricity: float
    compactness: float
    solidity: float
    oriented_extent: float
    norm_perimeter: float
    front_depth_ratio: float
    mid_depth_ratio: float
    rear_depth_ratio: float
    chest_to_hip_ratio: float
    dorsal_curvature_idx: float
    hu_m1: float
    hu_m2: float
    hu_m3: float


class InstanceResult(BaseModel):
    instance_id: int
    coco_class: str
    det_confidence: float
    is_truncated: bool
    is_lateral_profile: bool
    facing_dir: Literal["left", "right"]
    bbox: List[int] = Field(description="[x, y, width, height]")
    contour_polygon: List[Point2D]
    anatomical_px: AnatomicalMetricsPx
    anatomical_ratios: AnatomicalRatios
    anatomical_lines: AnatomicalLines
    dorsal_lines: Optional[DorsalLines] = None
    alternate_lateral: Optional[AlternateLateralVariant] = None
    geometric_features: GeometricFeatures


class AnalyzeResponse(BaseModel):
    request_id: str
    processing_time_ms: int
    image_meta: ImageMeta
    screening: ScreeningResult
    calibration: CalibrationResult
    instances: List[InstanceResult]


# === Phase 3: Persistence, History, Profiles, Reports ===


class BuffaloInfo(BaseModel):
    id: int
    buffalo_code: str
    name: Optional[str] = None
    age_group: Literal["calf", "juvenile", "adult", "unknown"] = "adult"
    sex: Literal["male", "female", "unknown"] = "unknown"
    farm_location: Optional[str] = None
    created_at: str


class MeasurementMetricPayload(BaseModel):
    instance_index: int = 1
    det_confidence: float = 0.0

    wh_px: Optional[float] = None
    hh_px: Optional[float] = None
    bl_px: Optional[float] = None
    cd_px: Optional[float] = None
    cc_proxy_px: Optional[float] = None
    cbw_px: Optional[float] = None
    cbc_proxy_px: Optional[float] = None
    cw_px: Optional[float] = None
    hw_px: Optional[float] = None

    wh_cm: Optional[float] = None
    hh_cm: Optional[float] = None
    bl_cm: Optional[float] = None
    cd_cm: Optional[float] = None
    cc_proxy_cm: Optional[float] = None
    cbw_cm: Optional[float] = None
    cbc_proxy_cm: Optional[float] = None
    cw_cm: Optional[float] = None
    hw_cm: Optional[float] = None

    bl_to_wh: Optional[float] = None
    hh_to_wh: Optional[float] = None
    cd_to_wh: Optional[float] = None
    cc_proxy_to_wh: Optional[float] = None
    cbw_to_wh: Optional[float] = None
    cbc_proxy_to_wh: Optional[float] = None
    cw_to_hw: Optional[float] = None

    estimated_weight_kg: Optional[float] = None
    solidity: Optional[float] = None
    compactness: Optional[float] = None
    elongation_ratio: Optional[float] = None
    eccentricity: Optional[float] = None
    dorsal_curvature_idx: Optional[float] = None
    geometric_json: Optional[str] = None
    landmarks_json: Optional[str] = None


class CreateMeasurementInput(BaseModel):
    buffalo_code: Optional[str] = None
    buffalo_name: Optional[str] = None
    age_group: Literal["calf", "juvenile", "adult", "unknown"] = "adult"
    sex: Literal["male", "female", "unknown"] = "unknown"
    farm_location: Optional[str] = None
    captured_at: Optional[str] = None
    view_mode: Literal["lateral", "dorsal"] = "lateral"
    facing_dir: Optional[Literal["left", "right"]] = None
    screening_category: str = "unavailable"
    screening_confidence: float = 0.0
    suitability_status: Literal["suitable", "warning", "not_recommended", "unavailable"] = "unavailable"
    calibration_method: Literal["none", "manual_2click", "aruco"] = "none"
    reference_cm: Optional[float] = None
    scale_cm_per_px: Optional[float] = None
    was_manually_adjusted: bool = False
    notes: Optional[str] = None
    metrics: MeasurementMetricPayload


class MeasurementRecord(BaseModel):
    id: int
    buffalo: Optional[BuffaloInfo] = None
    captured_at: str
    image_url: Optional[str] = None
    annotated_image_url: Optional[str] = None
    view_mode: str
    facing_dir: Optional[str] = None
    screening_category: str
    screening_confidence: float
    suitability_status: str
    calibration_method: str
    reference_cm: Optional[float] = None
    scale_cm_per_px: Optional[float] = None
    was_manually_adjusted: bool
    notes: Optional[str] = None
    created_at: str
    metrics: Optional[MeasurementMetricPayload] = None


class PaginationMeta(BaseModel):
    page: int
    page_size: int
    total_items: int
    total_pages: int


class HistorySummary(BaseModel):
    total_measurements: int
    total_buffaloes: int
    avg_bl_to_wh: Optional[float] = None
    avg_wh_cm: Optional[float] = None


class MeasurementListResponse(BaseModel):
    items: List[MeasurementRecord]
    pagination: PaginationMeta
    summary: HistorySummary


class BuffaloProfileResponse(BaseModel):
    buffalo: BuffaloInfo
    session_count: int
    measurements: List[MeasurementRecord]
