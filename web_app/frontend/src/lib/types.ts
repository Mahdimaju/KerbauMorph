export type Point2D = [number, number];
export type LineSegment = [Point2D, Point2D];

export type ViewMode = "lateral" | "dorsal";
export type RequestViewMode = "lateral" | "dorsal" | "auto";
export type SuitabilityStatus = "suitable" | "warning" | "not_recommended" | "unavailable";
export type CalibrationMethod = "none" | "aruco" | "manual_2click";
export type FacingDir = "left" | "right";
export type AgeGroup = "calf" | "juvenile" | "adult" | "unknown";
export type SexType = "male" | "female" | "unknown";

export interface HealthResponse {
  status: "ok" | "degraded";
  device: string;
  cuda_available: boolean;
  screening_model_loaded: boolean;
  screening_arch: string | null;
  screening_classes: string[];
  segmentation_backend: string;
  segmentation_loaded: boolean;
  version: string;
}

export interface ImageMeta {
  width: number;
  height: number;
  original_width: number;
  original_height: number;
  view_mode: RequestViewMode;
  effective_view_mode: ViewMode;
  filename: string | null;
}

export interface ScreeningResult {
  predicted_category: string;
  confidence: number;
  probabilities: Record<string, number>;
  suitability_status: SuitabilityStatus;
  message: string;
  recommendation: string;
}

export interface CalibrationResult {
  method: CalibrationMethod;
  detected: boolean;
  marker_id: number | null;
  reference_cm: number | null;
  marker_px_size: number | null;
  scale_cm_per_px: number | null;
  marker_corners: [number, number][] | null;
  dictionary_used: string | null;
}

export interface AnatomicalMetricsPx {
  WH: number;
  HH: number;
  BL: number;
  CD: number;
  CC_proxy: number;
  CBW: number;
  CBC_proxy: number;
  CW: number | null;
  HW: number | null;
}

export interface AnatomicalRatios {
  BL_to_WH: number;
  HH_to_WH: number;
  CD_to_WH: number;
  CC_proxy_to_WH: number;
  CBW_to_WH: number;
  CBC_proxy_to_WH: number;
  CW_to_HW: number | null;
}

export interface AnatomicalLines {
  WH: LineSegment;
  HH: LineSegment;
  BL: LineSegment;
  CD: LineSegment;
  CBW: LineSegment;
}

export interface DorsalLines {
  CW: LineSegment;
  HW: LineSegment;
}

export interface AlternateLateralVariant {
  facing_dir: FacingDir;
  anatomical_px: AnatomicalMetricsPx;
  anatomical_ratios: AnatomicalRatios;
  anatomical_lines: AnatomicalLines;
}

export interface GeometricFeatures {
  area_px: number;
  area_img_frac: number;
  perimeter_px: number;
  major_axis_px: number;
  minor_axis_px: number;
  bbox_aspect_ratio: number;
  elongation_ratio: number;
  ellipse_axis_ratio: number;
  eccentricity: number;
  compactness: number;
  solidity: number;
  oriented_extent: number;
  norm_perimeter: number;
  front_depth_ratio: number;
  mid_depth_ratio: number;
  rear_depth_ratio: number;
  chest_to_hip_ratio: number;
  dorsal_curvature_idx: number;
  hu_m1: number;
  hu_m2: number;
  hu_m3: number;
}

export interface InstanceResult {
  instance_id: number;
  coco_class: string;
  det_confidence: number;
  is_truncated: boolean;
  is_lateral_profile: boolean;
  facing_dir: FacingDir;
  bbox: [number, number, number, number];
  contour_polygon: Point2D[];
  anatomical_px: AnatomicalMetricsPx;
  anatomical_ratios: AnatomicalRatios;
  anatomical_lines: AnatomicalLines;
  dorsal_lines: DorsalLines | null;
  alternate_lateral: AlternateLateralVariant | null;
  geometric_features: GeometricFeatures;
}

export interface AnalyzeResponse {
  request_id: string;
  processing_time_ms: number;
  image_meta: ImageMeta;
  screening: ScreeningResult;
  calibration: CalibrationResult;
  instances: InstanceResult[];
}

export interface BuffaloInfo {
  id: number;
  buffalo_code: string;
  name: string | null;
  age_group: AgeGroup;
  sex: SexType;
  farm_location: string | null;
  created_at: string;
}

export interface MeasurementMetricPayload {
  instance_index: number;
  det_confidence: number;
  wh_px?: number | null;
  hh_px?: number | null;
  bl_px?: number | null;
  cd_px?: number | null;
  cc_proxy_px?: number | null;
  cbw_px?: number | null;
  cbc_proxy_px?: number | null;
  cw_px?: number | null;
  hw_px?: number | null;
  wh_cm?: number | null;
  hh_cm?: number | null;
  bl_cm?: number | null;
  cd_cm?: number | null;
  cc_proxy_cm?: number | null;
  cbw_cm?: number | null;
  cbc_proxy_cm?: number | null;
  cw_cm?: number | null;
  hw_cm?: number | null;
  bl_to_wh?: number | null;
  hh_to_wh?: number | null;
  cd_to_wh?: number | null;
  cc_proxy_to_wh?: number | null;
  cbw_to_wh?: number | null;
  cbc_proxy_to_wh?: number | null;
  cw_to_hw?: number | null;
  estimated_weight_kg?: number | null;
  solidity?: number | null;
  compactness?: number | null;
  elongation_ratio?: number | null;
  eccentricity?: number | null;
  dorsal_curvature_idx?: number | null;
  geometric_json?: string | null;
  landmarks_json?: string | null;
}

export interface CreateMeasurementInput {
  buffalo_code?: string | null;
  buffalo_name?: string | null;
  age_group: AgeGroup;
  sex: SexType;
  farm_location?: string | null;
  captured_at?: string | null;
  view_mode: ViewMode;
  facing_dir?: FacingDir | null;
  screening_category: string;
  screening_confidence: number;
  suitability_status: SuitabilityStatus;
  calibration_method: CalibrationMethod;
  reference_cm?: number | null;
  scale_cm_per_px?: number | null;
  was_manually_adjusted: boolean;
  notes?: string | null;
  metrics: MeasurementMetricPayload;
}

export interface MeasurementRecord {
  id: number;
  buffalo: BuffaloInfo | null;
  captured_at: string;
  image_url: string | null;
  annotated_image_url: string | null;
  view_mode: ViewMode;
  facing_dir: FacingDir | null;
  screening_category: string;
  screening_confidence: number;
  suitability_status: SuitabilityStatus;
  calibration_method: CalibrationMethod;
  reference_cm: number | null;
  scale_cm_per_px: number | null;
  was_manually_adjusted: boolean;
  notes: string | null;
  created_at: string;
  metrics: MeasurementMetricPayload | null;
}

export interface PaginationMeta {
  page: number;
  page_size: number;
  total_items: number;
  total_pages: number;
}

export interface HistorySummary {
  total_measurements: number;
  total_buffaloes: number;
  avg_bl_to_wh: number | null;
  avg_wh_cm: number | null;
}

export interface MeasurementListResponse {
  items: MeasurementRecord[];
  pagination: PaginationMeta;
  summary: HistorySummary;
}

export interface BuffaloProfileResponse {
  buffalo: BuffaloInfo;
  session_count: number;
  measurements: MeasurementRecord[];
}

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
