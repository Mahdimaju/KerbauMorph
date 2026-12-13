import type {
  AnalyzeResponse,
  ApiErrorEnvelope,
  BuffaloProfileResponse,
  CreateMeasurementInput,
  HealthResponse,
  MeasurementListResponse,
  MeasurementRecord,
  RequestViewMode,
  SuitabilityStatus,
  ViewMode,
} from "./types";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") || "http://127.0.0.1:8000";

export class ApiClientError extends Error {
  code: string;
  status: number;

  constructor(message: string, code = "REQUEST_FAILED", status = 0) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.status = status;
  }
}

async function parseError(res: Response): Promise<ApiClientError> {
  try {
    const body = (await res.json()) as Partial<ApiErrorEnvelope>;
    if (body?.error?.message) {
      return new ApiClientError(body.error.message, body.error.code || `HTTP_${res.status}`, res.status);
    }
  } catch {
    // fallback below
  }
  return new ApiClientError(
    `Permintaan gagal dengan kode HTTP ${res.status}.`,
    `HTTP_${res.status}`,
    res.status
  );
}

export function resolveApiUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  return `${API_BASE}${path.startsWith("/") ? path : `/${path}`}`;
}

export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const res = await fetch(`${API_BASE}/api/v1/health`, {
    method: "GET",
    cache: "no-store",
    signal,
  });
  if (!res.ok) throw await parseError(res);
  return (await res.json()) as HealthResponse;
}

export async function analyzeBuffaloImage(
  file: File,
  opts: {
    viewMode: RequestViewMode;
    scoreThresh?: number;
    detectAruco?: boolean;
    arucoSizeCm?: number;
    arucoDict?: string;
  }
): Promise<AnalyzeResponse> {
  const form = new FormData();
  form.append("file", file);
  form.append("view_mode", opts.viewMode);
  form.append("score_thresh", String(opts.scoreThresh ?? 0.55));
  form.append("detect_aruco", String(opts.detectAruco ?? false));
  form.append("aruco_size_cm", String(opts.arucoSizeCm ?? 20.0));
  form.append("aruco_dict", opts.arucoDict ?? "DICT_4X4_50");

  const res = await fetch(`${API_BASE}/api/v1/analyze`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) throw await parseError(res);
  return (await res.json()) as AnalyzeResponse;
}

export async function saveMeasurement(
  payload: CreateMeasurementInput,
  originalFile: File | null,
  annotatedBlob: Blob | null
): Promise<MeasurementRecord> {
  const form = new FormData();
  form.append("payload_json", JSON.stringify(payload));
  if (originalFile) {
    form.append("original_image", originalFile, originalFile.name);
  }
  if (annotatedBlob) {
    form.append("annotated_image", annotatedBlob, "annotated_overlay.png");
  }

  const res = await fetch(`${API_BASE}/api/v1/measurements`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) throw await parseError(res);
  return (await res.json()) as MeasurementRecord;
}

export async function fetchMeasurements(params: {
  page?: number;
  pageSize?: number;
  q?: string;
  viewMode?: ViewMode | "";
  suitabilityStatus?: SuitabilityStatus | "";
  buffaloCode?: string;
}): Promise<MeasurementListResponse> {
  const qs = new URLSearchParams();
  if (params.page) qs.set("page", String(params.page));
  if (params.pageSize) qs.set("page_size", String(params.pageSize));
  if (params.q?.trim()) qs.set("q", params.q.trim());
  if (params.viewMode) qs.set("view_mode", params.viewMode);
  if (params.suitabilityStatus) qs.set("suitability_status", params.suitabilityStatus);
  if (params.buffaloCode?.trim()) qs.set("buffalo_code", params.buffaloCode.trim());

  const res = await fetch(`${API_BASE}/api/v1/measurements?${qs.toString()}`, {
    cache: "no-store",
  });
  if (!res.ok) throw await parseError(res);
  return (await res.json()) as MeasurementListResponse;
}

export async function deleteMeasurement(id: number): Promise<void> {
  const res = await fetch(`${API_BASE}/api/v1/measurements/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) throw await parseError(res);
}

export async function fetchBuffaloProfile(code: string): Promise<BuffaloProfileResponse> {
  const res = await fetch(`${API_BASE}/api/v1/buffaloes/${encodeURIComponent(code)}`, {
    cache: "no-store",
  });
  if (!res.ok) throw await parseError(res);
  return (await res.json()) as BuffaloProfileResponse;
}

export function getMeasurementPdfUrl(id: number): string {
  return `${API_BASE}/api/v1/measurements/${id}/report`;
}

export function getMeasurementsCsvUrl(params?: {
  viewMode?: ViewMode | "";
  buffaloCode?: string;
  ids?: number[];
}): string {
  const qs = new URLSearchParams({ format: "csv" });
  if (params?.viewMode) qs.set("view_mode", params.viewMode);
  if (params?.buffaloCode) qs.set("buffalo_code", params.buffaloCode);
  if (params?.ids?.length) qs.set("ids", params.ids.join(","));
  return `${API_BASE}/api/v1/measurements/export?${qs.toString()}`;
}

export function getArucoPdfUrl(markerId = 0, sizeCm = 20): string {
  return `${API_BASE}/api/v1/guide/aruco-pdf?marker_id=${markerId}&size_cm=${sizeCm}`;
}
