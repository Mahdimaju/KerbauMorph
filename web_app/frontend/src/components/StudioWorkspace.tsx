"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowClockwise,
  Camera,
  SlidersHorizontal,
  UploadSimple,
  WarningCircle,
} from "@phosphor-icons/react";
import {
  analyzeBuffaloImage,
  ApiClientError,
  getMeasurementPdfUrl,
  saveMeasurement,
} from "@/lib/api";
import {
  computeSchaefferWeightKg,
  euclideanPx,
  recomputeMetricsFromLines,
  triggerSingleSessionCsvDownload,
} from "@/lib/morphoMath";
import type {
  AnalyzeResponse,
  AnatomicalLines,
  CalibrationMethod,
  CreateMeasurementInput,
  DorsalLines,
  FacingDir,
  MeasurementRecord,
  Point2D,
  ViewMode,
} from "@/lib/types";
import {
  MorphoCanvas,
  type CanvasToolMode,
  type EditableLineKey,
  type MorphoCanvasHandle,
} from "./MorphoCanvas";
import { MetricsPanel } from "./MetricsPanel";
import { SaveMeasurementModal, type SaveFormValues } from "./SaveMeasurementModal";
import { ScreeningBadge } from "./ScreeningBadge";

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);

const LOADING_STAGES = [
  "Mengunggah dan memeriksa orientasi foto...",
  "Menilai kelayakan citra (DenseNet121) dan segmentasi tubuh (Mask R-CNN)...",
  "Menghitung garis anatomis WH, HH, BL, CD, dan CBW...",
];

interface EditableInstanceState {
  facingDir: FacingDir;
  flipped: boolean;
  lateralLines: AnatomicalLines;
  dorsalLines: DorsalLines | null;
  wasManual: boolean;
}

export function StudioWorkspace() {
  const searchParams = useSearchParams();
  const prefillCode = searchParams.get("buffalo_code") ?? "";

  const canvasRef = useRef<MorphoCanvasHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  // Pre-analysis controls
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [requestViewMode, setRequestViewMode] = useState<ViewMode>("lateral");
  const [detectAruco, setDetectAruco] = useState(false);
  const [arucoSizeCm, setArucoSizeCm] = useState(20);
  const [dragActive, setDragActive] = useState(false);

  // Analysis lifecycle
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [loadingStageIdx, setLoadingStageIdx] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null);
  const [lastThreshUsed, setLastThreshUsed] = useState(0.55);

  // Interactive studio state
  const [activeViewMode, setActiveViewMode] = useState<ViewMode>("lateral");
  const [activeInstanceId, setActiveInstanceId] = useState<number>(1);
  const [editsByInstance, setEditsByInstance] = useState<Record<number, EditableInstanceState>>({});
  const [acknowledgedWarning, setAcknowledgedWarning] = useState(false);

  // Calibration state
  const [toolMode, setToolMode] = useState<CanvasToolMode>("inspect");
  const [calibrationMethod, setCalibrationMethod] = useState<CalibrationMethod>("none");
  const [calibPoints, setCalibPoints] = useState<[Point2D, Point2D] | null>(null);
  const [pendingCalibStart, setPendingCalibStart] = useState<Point2D | null>(null);
  const [referenceCm, setReferenceCm] = useState<number>(100);

  // Save modal state
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedRecord, setSavedRecord] = useState<MeasurementRecord | null>(null);

  // Revoke object URL on unmount / change
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  // Step through honest loading stage text while waiting for CPU inference
  useEffect(() => {
    if (!isAnalyzing) {
      setLoadingStageIdx(0);
      return;
    }
    const t1 = window.setTimeout(() => setLoadingStageIdx(1), 650);
    const t2 = window.setTimeout(() => setLoadingStageIdx(2), 2400);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [isAnalyzing]);

  const runAnalysis = useCallback(
    async (file: File, viewModeOverride?: ViewMode, scoreThresh = 0.55) => {
      const targetMode = viewModeOverride ?? requestViewMode;
      setIsAnalyzing(true);
      setErrorMsg(null);
      setAcknowledgedWarning(false);
      setSavedRecord(null);
      setToolMode("inspect");
      setCalibPoints(null);
      setPendingCalibStart(null);
      setLastThreshUsed(scoreThresh);

      try {
        const res = await analyzeBuffaloImage(file, {
          viewMode: targetMode,
          scoreThresh,
          detectAruco,
          arucoSizeCm,
        });
        setAnalysis(res);
        setActiveViewMode(res.image_meta.effective_view_mode);

        // Initialize editable state per detected instance
        const initEdits: Record<number, EditableInstanceState> = {};
        for (const inst of res.instances) {
          initEdits[inst.instance_id] = {
            facingDir: inst.facing_dir,
            flipped: false,
            lateralLines: {
              WH: [[...inst.anatomical_lines.WH[0]], [...inst.anatomical_lines.WH[1]]],
              HH: [[...inst.anatomical_lines.HH[0]], [...inst.anatomical_lines.HH[1]]],
              BL: [[...inst.anatomical_lines.BL[0]], [...inst.anatomical_lines.BL[1]]],
              CD: [[...inst.anatomical_lines.CD[0]], [...inst.anatomical_lines.CD[1]]],
              CBW: [[...inst.anatomical_lines.CBW[0]], [...inst.anatomical_lines.CBW[1]]],
            },
            dorsalLines: inst.dorsal_lines
              ? {
                  CW: [[...inst.dorsal_lines.CW[0]], [...inst.dorsal_lines.CW[1]]],
                  HW: [[...inst.dorsal_lines.HW[0]], [...inst.dorsal_lines.HW[1]]],
                }
              : null,
            wasManual: false,
          };
        }
        setEditsByInstance(initEdits);
        setActiveInstanceId(res.instances[0]?.instance_id ?? 1);

        if (res.calibration.detected && res.calibration.scale_cm_per_px) {
          setCalibrationMethod("aruco");
        } else {
          setCalibrationMethod("none");
        }
      } catch (err) {
        if (err instanceof ApiClientError) {
          setErrorMsg(`${err.message} (${err.code})`);
        } else {
          setErrorMsg(
            "Tidak dapat terhubung ke server backend AI. Pastikan server FastAPI berjalan di port 8000."
          );
        }
      } finally {
        setIsAnalyzing(false);
      }
    },
    [requestViewMode, detectAruco, arucoSizeCm]
  );

  const handleFileChosen = useCallback(
    (file: File | null | undefined) => {
      if (!file) return;
      if (!ALLOWED_MIME.has(file.type) && !/\.(jpe?g|png|webp)$/i.test(file.name)) {
        setErrorMsg("Format berkas tidak didukung. Gunakan foto .jpg, .jpeg, .png, atau .webp.");
        return;
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        setErrorMsg("Ukuran foto melebihi batas 15 MB. Kompres atau pilih foto lain.");
        return;
      }
      setErrorMsg(null);
      setSelectedFile(file);
      const nextUrl = URL.createObjectURL(file);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      void runAnalysis(file);
    },
    [runAnalysis]
  );

  const activeInstance = useMemo(() => {
    if (!analysis || analysis.instances.length === 0) return null;
    return analysis.instances.find((i) => i.instance_id === activeInstanceId) ?? analysis.instances[0];
  }, [analysis, activeInstanceId]);

  const activeEdit = useMemo(() => {
    if (!activeInstance) return null;
    return editsByInstance[activeInstance.instance_id] ?? null;
  }, [activeInstance, editsByInstance]);

  // Compute live anatomical px & ratios from current (possibly edited) lines
  const liveComputed = useMemo(() => {
    if (!activeInstance || !activeEdit) return null;
    if (!activeEdit.wasManual) {
      if (activeEdit.flipped && activeInstance.alternate_lateral) {
        return {
          px: activeInstance.alternate_lateral.anatomical_px,
          ratios: activeInstance.alternate_lateral.anatomical_ratios,
        };
      }
      return {
        px: activeInstance.anatomical_px,
        ratios: activeInstance.anatomical_ratios,
      };
    }
    return recomputeMetricsFromLines(activeEdit.lateralLines, activeEdit.dorsalLines);
  }, [activeInstance, activeEdit]);

  const calibPxSpan = useMemo(() => {
    if (!calibPoints) return null;
    return euclideanPx(calibPoints[0], calibPoints[1]);
  }, [calibPoints]);

  const scaleCmPerPx = useMemo(() => {
    if (calibrationMethod === "manual_2click" && calibPxSpan && calibPxSpan > 0 && referenceCm > 0) {
      return referenceCm / calibPxSpan;
    }
    if (calibrationMethod === "aruco" && analysis?.calibration.detected && analysis.calibration.scale_cm_per_px) {
      return analysis.calibration.scale_cm_per_px;
    }
    return null;
  }, [calibrationMethod, calibPxSpan, referenceCm, analysis]);

  const weightKg = useMemo(() => {
    if (activeViewMode !== "lateral" || !scaleCmPerPx || !liveComputed) return null;
    const blCm = liveComputed.px.BL * scaleCmPerPx;
    const ccCm = liveComputed.px.CC_proxy * scaleCmPerPx;
    return computeSchaefferWeightKg(blCm, ccCm);
  }, [activeViewMode, scaleCmPerPx, liveComputed]);

  const handleUpdateEndpoint = useCallback(
    (key: EditableLineKey, endIdx: 0 | 1, pt: Point2D) => {
      if (!activeInstance) return;
      const instId = activeInstance.instance_id;
      setEditsByInstance((prev) => {
        const cur = prev[instId];
        if (!cur) return prev;
        if (key === "CW" || key === "HW") {
          if (!cur.dorsalLines) return prev;
          const nextSeg: [Point2D, Point2D] =
            endIdx === 0 ? [pt, cur.dorsalLines[key][1]] : [cur.dorsalLines[key][0], pt];
          return {
            ...prev,
            [instId]: {
              ...cur,
              dorsalLines: { ...cur.dorsalLines, [key]: nextSeg },
              wasManual: true,
            },
          };
        }
        const nextSeg: [Point2D, Point2D] =
          endIdx === 0 ? [pt, cur.lateralLines[key][1]] : [cur.lateralLines[key][0], pt];
        return {
          ...prev,
          [instId]: {
            ...cur,
            lateralLines: { ...cur.lateralLines, [key]: nextSeg },
            wasManual: true,
          },
        };
      });
      setSavedRecord(null);
    },
    [activeInstance]
  );

  const handleFlipFacing = useCallback(() => {
    if (!activeInstance || !activeInstance.alternate_lateral) return;
    const instId = activeInstance.instance_id;
    setEditsByInstance((prev) => {
      const cur = prev[instId];
      if (!cur) return prev;
      const nextFlipped = !cur.flipped;
      const src = nextFlipped ? activeInstance.alternate_lateral! : activeInstance;
      return {
        ...prev,
        [instId]: {
          ...cur,
          flipped: nextFlipped,
          facingDir: src.facing_dir,
          lateralLines: {
            WH: [[...src.anatomical_lines.WH[0]], [...src.anatomical_lines.WH[1]]],
            HH: [[...src.anatomical_lines.HH[0]], [...src.anatomical_lines.HH[1]]],
            BL: [[...src.anatomical_lines.BL[0]], [...src.anatomical_lines.BL[1]]],
            CD: [[...src.anatomical_lines.CD[0]], [...src.anatomical_lines.CD[1]]],
            CBW: [[...src.anatomical_lines.CBW[0]], [...src.anatomical_lines.CBW[1]]],
          },
          wasManual: false,
        },
      };
    });
    setSavedRecord(null);
  }, [activeInstance]);

  const handleResetToAi = useCallback(() => {
    if (!activeInstance) return;
    const instId = activeInstance.instance_id;
    setEditsByInstance((prev) => ({
      ...prev,
      [instId]: {
        facingDir: activeInstance.facing_dir,
        flipped: false,
        lateralLines: {
          WH: [[...activeInstance.anatomical_lines.WH[0]], [...activeInstance.anatomical_lines.WH[1]]],
          HH: [[...activeInstance.anatomical_lines.HH[0]], [...activeInstance.anatomical_lines.HH[1]]],
          BL: [[...activeInstance.anatomical_lines.BL[0]], [...activeInstance.anatomical_lines.BL[1]]],
          CD: [[...activeInstance.anatomical_lines.CD[0]], [...activeInstance.anatomical_lines.CD[1]]],
          CBW: [[...activeInstance.anatomical_lines.CBW[0]], [...activeInstance.anatomical_lines.CBW[1]]],
        },
        dorsalLines: activeInstance.dorsal_lines
          ? {
              CW: [[...activeInstance.dorsal_lines.CW[0]], [...activeInstance.dorsal_lines.CW[1]]],
              HW: [[...activeInstance.dorsal_lines.HW[0]], [...activeInstance.dorsal_lines.HW[1]]],
            }
          : null,
        wasManual: false,
      },
    }));
    setSavedRecord(null);
  }, [activeInstance]);

  const handleSaveSubmit = async (values: SaveFormValues) => {
    if (!analysis || !activeInstance || !activeEdit || !liveComputed) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      const annotatedBlob = (await canvasRef.current?.exportAnnotatedBlob()) ?? null;
      const toCm = (v: number | null) => (scaleCmPerPx && v !== null ? Number((v * scaleCmPerPx).toFixed(2)) : null);
      const payload: CreateMeasurementInput = {
        buffalo_code: values.buffalo_code.trim() || null,
        buffalo_name: values.buffalo_name.trim() || null,
        age_group: values.age_group,
        sex: values.sex,
        farm_location: values.farm_location.trim() || null,
        captured_at: values.captured_at ? `${values.captured_at}T00:00:00Z` : undefined,
        view_mode: activeViewMode,
        facing_dir: activeEdit.facingDir,
        screening_category: analysis.screening.predicted_category,
        screening_confidence: analysis.screening.confidence,
        suitability_status: analysis.screening.suitability_status,
        calibration_method: scaleCmPerPx ? calibrationMethod : "none",
        reference_cm:
          calibrationMethod === "manual_2click"
            ? referenceCm
            : calibrationMethod === "aruco"
            ? analysis.calibration.reference_cm
            : null,
        scale_cm_per_px: scaleCmPerPx,
        was_manually_adjusted: activeEdit.wasManual,
        notes: values.notes.trim() || null,
        metrics: {
          instance_index: activeInstance.instance_id,
          det_confidence: activeInstance.det_confidence,
          wh_px: liveComputed.px.WH,
          hh_px: liveComputed.px.HH,
          bl_px: liveComputed.px.BL,
          cd_px: liveComputed.px.CD,
          cc_proxy_px: liveComputed.px.CC_proxy,
          cbw_px: liveComputed.px.CBW,
          cbc_proxy_px: liveComputed.px.CBC_proxy,
          cw_px: liveComputed.px.CW,
          hw_px: liveComputed.px.HW,
          wh_cm: toCm(liveComputed.px.WH),
          hh_cm: toCm(liveComputed.px.HH),
          bl_cm: toCm(liveComputed.px.BL),
          cd_cm: toCm(liveComputed.px.CD),
          cc_proxy_cm: toCm(liveComputed.px.CC_proxy),
          cbw_cm: toCm(liveComputed.px.CBW),
          cbc_proxy_cm: toCm(liveComputed.px.CBC_proxy),
          cw_cm: toCm(liveComputed.px.CW),
          hw_cm: toCm(liveComputed.px.HW),
          bl_to_wh: liveComputed.ratios.BL_to_WH,
          hh_to_wh: liveComputed.ratios.HH_to_WH,
          cd_to_wh: liveComputed.ratios.CD_to_WH,
          cc_proxy_to_wh: liveComputed.ratios.CC_proxy_to_WH,
          cbw_to_wh: liveComputed.ratios.CBW_to_WH,
          cbc_proxy_to_wh: liveComputed.ratios.CBC_proxy_to_WH,
          cw_to_hw: liveComputed.ratios.CW_to_HW,
          estimated_weight_kg: weightKg,
          solidity: activeInstance.geometric_features.solidity,
          compactness: activeInstance.geometric_features.compactness,
          elongation_ratio: activeInstance.geometric_features.elongation_ratio,
          eccentricity: activeInstance.geometric_features.eccentricity,
          dorsal_curvature_idx: activeInstance.geometric_features.dorsal_curvature_idx,
          geometric_json: JSON.stringify(activeInstance.geometric_features),
          landmarks_json: JSON.stringify({
            contour_polygon: activeInstance.contour_polygon,
            anatomical_lines: activeEdit.lateralLines,
            dorsal_lines: activeEdit.dorsalLines,
          }),
        },
      };

      const saved = await saveMeasurement(payload, selectedFile, annotatedBlob);
      setSavedRecord(saved);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Gagal menyimpan hasil ke basis data.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDownloadPdf = () => {
    if (savedRecord) {
      window.open(getMeasurementPdfUrl(savedRecord.id), "_blank", "noopener,noreferrer");
      return;
    }
    setSaveError(null);
    setSaveModalOpen(true);
  };

  const handleExportCsv = () => {
    if (!analysis || !activeEdit || !liveComputed) return;
    triggerSingleSessionCsvDownload({
      filename: analysis.image_meta.filename || "kerbau.jpg",
      viewMode: activeViewMode,
      facingDir: activeEdit.facingDir,
      screeningCategory: analysis.screening.predicted_category,
      screeningConfidence: analysis.screening.confidence,
      calibrationMethod: scaleCmPerPx ? calibrationMethod : "none",
      scaleCmPerPx,
      wasManual: activeEdit.wasManual,
      px: liveComputed.px,
      ratios: liveComputed.ratios,
      weightKg,
    });
  };

  const resetForNewPhoto = () => {
    setSelectedFile(null);
    setAnalysis(null);
    setErrorMsg(null);
    setSavedRecord(null);
    setCalibPoints(null);
    setPendingCalibStart(null);
    setToolMode("inspect");
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  };

  return (
    <div className="space-y-4">
      {/* Hidden native inputs for file picker and rear mobile camera */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={(e) => {
          handleFileChosen(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        onChange={(e) => {
          handleFileChosen(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {/* Compact Studio Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1
            className="font-bold tracking-tight text-[var(--text-primary)]"
            style={{ fontSize: "clamp(1.25rem, 1.1rem + 0.8vw, 1.625rem)" }}
          >
            Studio Pengukuran Morfometrik Kerbau Rawa
          </h1>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
            Unggah atau potret kerbau untuk ekstraksi otomatis WH, HH, BL, CD, CBW, atau CW/HW beserta kalibrasi skala sentimeter.
          </p>
        </div>

        {analysis ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="num-tabular rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-secondary)]">
              {(analysis.processing_time_ms / 1000).toFixed(2).replace(".", ",")} dtk
            </span>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
            >
              <UploadSimple size={16} aria-hidden="true" />
              Ganti Foto
            </button>
          </div>
        ) : null}
      </div>

      {/* Global validation / network error banner */}
      {errorMsg ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--status-danger-fg)]/35 bg-[var(--status-danger-bg)] p-4 text-sm text-[var(--status-danger-fg)]"
        >
          <div className="flex items-start gap-2.5">
            <WarningCircle size={20} weight="bold" className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
          {selectedFile ? (
            <button
              type="button"
              onClick={() => void runAnalysis(selectedFile)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] bg-[var(--status-danger-fg)] px-3.5 text-xs font-semibold text-white hover:bg-[#7F1616]"
            >
              <ArrowClockwise size={15} aria-hidden="true" />
              Coba Lagi
            </button>
          ) : null}
        </div>
      ) : null}

      {/* STATE 1: Empty Dropzone (Before upload) */}
      {!analysis && !isAnalyzing ? (
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(310px,1fr)]">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              handleFileChosen(e.dataTransfer.files?.[0]);
            }}
            className={`relative flex min-h-[340px] flex-col items-center justify-center rounded-[12px] border-2 border-dashed p-6 text-center transition-colors sm:min-h-[420px] ${
              dragActive
                ? "border-[var(--brand-primary)] bg-[var(--brand-primary-tint)]/60"
                : "border-[var(--border-control)] bg-[var(--bg-surface)]"
            }`}
          >
            {/* Viewfinder corner ticks identity motif */}
            <span className="pointer-events-none absolute top-3 left-3 h-4 w-4 border-t-2 border-l-2 border-[var(--brand-primary)]" aria-hidden="true" />
            <span className="pointer-events-none absolute top-3 right-3 h-4 w-4 border-t-2 border-r-2 border-[var(--brand-primary)]" aria-hidden="true" />
            <span className="pointer-events-none absolute bottom-3 left-3 h-4 w-4 border-b-2 border-l-2 border-[var(--brand-primary)]" aria-hidden="true" />
            <span className="pointer-events-none absolute bottom-3 right-3 h-4 w-4 border-b-2 border-r-2 border-[var(--brand-primary)]" aria-hidden="true" />

            <img
              src="/brand/logo-mark.png"
              alt="Logo KerbauMorph"
              width={64}
              height={64}
              fetchPriority="high"
              className="h-16 w-16 object-contain"
            />
            <h2 className="mt-4 text-lg font-bold text-[var(--text-primary)]">
              Unggah Foto Kerbau Rawa untuk Dianalisis
            </h2>
            <p className="mt-1.5 max-w-[46ch] text-sm text-[var(--text-secondary)]">
              Seret berkas ke area ini atau pilih foto dari perangkat. Format .jpg, .png, atau .webp maksimal 15 MB.
            </p>

            <div className="mt-6 flex w-full max-w-[420px] flex-col gap-2.5 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-[8px] bg-[var(--brand-primary)] px-5 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-primary-hover)]"
              >
                <UploadSimple size={19} weight="bold" aria-hidden="true" />
                Pilih Foto
              </button>
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-5 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
              >
                <Camera size={19} weight="bold" aria-hidden="true" />
                Ambil dari Kamera
              </button>
            </div>
          </div>

          {/* Pre-analysis configuration panel */}
          <aside className="flex flex-col justify-between gap-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <SlidersHorizontal size={18} className="text-[var(--brand-primary)]" aria-hidden="true" />
                <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                  Pengaturan Sebelum Analisis
                </h2>
              </div>

              <div>
                <span className="block text-xs font-semibold text-[var(--text-primary)]">
                  Mode Sudut Pandang Awal
                </span>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    aria-pressed={requestViewMode === "lateral"}
                    onClick={() => setRequestViewMode("lateral")}
                    className={`min-h-[48px] rounded-[8px] border px-3 py-2 text-left text-xs transition-colors ${
                      requestViewMode === "lateral"
                        ? "border-[var(--brand-primary)] bg-[var(--brand-primary-tint)] font-semibold text-[var(--brand-primary)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:border-[var(--border-control)]"
                    }`}
                  >
                    <span className="block text-sm font-semibold">Tampak Samping</span>
                    <span className="mt-0.5 block text-[11px] font-normal">WH, HH, BL, CD, CBW</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={requestViewMode === "dorsal"}
                    onClick={() => setRequestViewMode("dorsal")}
                    className={`min-h-[48px] rounded-[8px] border px-3 py-2 text-left text-xs transition-colors ${
                      requestViewMode === "dorsal"
                        ? "border-[var(--brand-secondary)] bg-[var(--brand-secondary-tint)] font-semibold text-[var(--brand-secondary)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:border-[var(--border-control)]"
                    }`}
                  >
                    <span className="block text-sm font-semibold">Tampak Atas</span>
                    <span className="mt-0.5 block text-[11px] font-normal">CW, HW, CW/HW</span>
                  </button>
                </div>
              </div>

              <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
                <label className="flex min-h-[36px] items-center gap-2.5 text-sm font-medium text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={detectAruco}
                    onChange={(e) => setDetectAruco(e.target.checked)}
                    className="h-4 w-4 accent-[var(--brand-primary)]"
                  />
                  Deteksi ArUco Marker otomatis
                </label>
                {detectAruco ? (
                  <div className="mt-2.5">
                    <label htmlFor="pre-aruco-cm" className="block text-xs font-medium text-[var(--text-secondary)]">
                      Panjang sisi marker ArUco (cm, kamus DICT_4X4_50)
                    </label>
                    <input
                      id="pre-aruco-cm"
                      type="number"
                      min={5}
                      max={200}
                      step={1}
                      value={arucoSizeCm}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (!Number.isNaN(v) && v > 0) setArucoSizeCm(v);
                      }}
                      className="num-tabular mt-1 min-h-[44px] w-full rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm"
                    />
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Aktifkan bila papan ArUco tercetak tampak pada foto. Anda tetap dapat mengkalibrasi skala lewat 2-Klik setelah analisis selesai.
                  </p>
                )}
              </div>
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
              Foto diproses otomatis ke sisi panjang maks 1024 px dengan koreksi orientasi EXIF. Mode sudut pandang juga dapat diganti seketika setelah analisis.
            </div>
          </aside>
        </section>
      ) : null}

      {/* STATE 2: Loading State (~4-5s CPU Inference) */}
      {isAnalyzing ? (
        <section
          role="status"
          aria-live="polite"
          className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6"
        >
          <div className="mx-auto flex max-w-[540px] flex-col items-center text-center">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Pratinjau foto yang sedang diproses"
                width={320}
                height={200}
                className="mb-4 max-h-[200px] w-auto rounded-[8px] border border-[var(--border-subtle)] object-contain opacity-80"
              />
            ) : null}
            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className="h-full bg-[var(--brand-primary)] transition-all duration-500"
                style={{ width: `${(loadingStageIdx + 1) * 30}%` }}
              />
            </div>
            <p className="mt-4 text-sm font-semibold text-[var(--text-primary)]">
              {LOADING_STAGES[loadingStageIdx]}
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Estimasi pemrosesan pada server CPU sekitar 4 hingga 6 detik per foto.
            </p>
          </div>
        </section>
      ) : null}

      {/* STATE 3: Analysis Complete */}
      {analysis && !isAnalyzing && previewUrl ? (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.85fr)_minmax(340px,1fr)] xl:items-start">
          {/* Left column: Interactive Optical Canvas */}
          <div className="min-w-0 xl:sticky xl:top-[72px]">
            <MorphoCanvas
              ref={canvasRef}
              imageSrc={previewUrl}
              imageWidth={analysis.image_meta.width}
              imageHeight={analysis.image_meta.height}
              viewMode={activeViewMode}
              instances={analysis.instances}
              activeInstanceId={activeInstance?.instance_id ?? 1}
              activeLateralLines={activeEdit?.lateralLines ?? null}
              activeDorsalLines={activeEdit?.dorsalLines ?? null}
              arucoCalibration={analysis.calibration}
              calibrationPoints={calibPoints}
              pendingCalibStart={pendingCalibStart}
              scaleCmPerPx={scaleCmPerPx}
              wasManuallyAdjusted={activeEdit?.wasManual ?? false}
              toolMode={toolMode}
              canFlipFacing={Boolean(activeInstance?.alternate_lateral)}
              onToolModeChange={(m) => {
                setToolMode(m);
                if (m === "calibrate") setCalibrationMethod("manual_2click");
              }}
              onSelectInstance={(id) => {
                setActiveInstanceId(id);
                setSavedRecord(null);
              }}
              onUpdateEndpoint={handleUpdateEndpoint}
              onCalibrationPointsChange={(pts, pending) => {
                setCalibPoints(pts);
                setPendingCalibStart(pending);
                if (pts) setCalibrationMethod("manual_2click");
              }}
              onFlipFacing={handleFlipFacing}
              onResetToAi={handleResetToAi}
            />
          </div>

          {/* Right column: Screening + Inspector / Zero-Instance Recovery */}
          <div className="min-w-0 space-y-4">
            <ScreeningBadge
              screening={analysis.screening}
              acknowledgedWarning={acknowledgedWarning}
              onAcknowledgeWarning={() => setAcknowledgedWarning(true)}
              onRetakePhoto={resetForNewPhoto}
            />

            {analysis.instances.length === 0 ? (
              <section className="rounded-[12px] border border-[var(--status-warning-fg)]/35 bg-[var(--status-warning-bg)] p-4">
                <h2 className="text-sm font-bold text-[var(--status-warning-fg)]">
                  Tidak ada individu kerbau terdeteksi (ambang {lastThreshUsed.toFixed(2)})
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-primary)]">
                  Foto mungkin terlalu jauh, terlalu gelap, atau sebagian besar tubuh tertutup pagar. Anda dapat mencoba ulang dengan ambang lebih rendah atau mengganti foto.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {selectedFile && lastThreshUsed > 0.35 ? (
                    <button
                      type="button"
                      onClick={() => void runAnalysis(selectedFile, activeViewMode, 0.35)}
                      className="min-h-[44px] rounded-[8px] bg-[var(--accent-calib)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-calib-hover)]"
                    >
                      Turunkan Ambang ke 0,35 dan Coba Lagi
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={resetForNewPhoto}
                    className="min-h-[44px] rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-4 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                  >
                    Ganti Foto Lain
                  </button>
                </div>
              </section>
            ) : activeInstance && activeEdit && liveComputed ? (
              <MetricsPanel
                viewMode={activeViewMode}
                onViewModeChange={(mode) => {
                  setActiveViewMode(mode);
                  setSavedRecord(null);
                }}
                instances={analysis.instances}
                activeInstanceId={activeInstance.instance_id}
                onSelectInstance={(id) => {
                  setActiveInstanceId(id);
                  setSavedRecord(null);
                }}
                activeFacingDir={activeEdit.facingDir}
                canFlipFacing={Boolean(activeInstance.alternate_lateral)}
                onFlipFacing={handleFlipFacing}
                calibrationMethod={calibrationMethod}
                onCalibrationMethodChange={(m) => {
                  setCalibrationMethod(m);
                  if (m !== "manual_2click" && toolMode === "calibrate") {
                    setToolMode("inspect");
                  }
                }}
                arucoCalibration={analysis.calibration}
                calibPxSpan={calibPxSpan}
                referenceCm={referenceCm}
                onReferenceCmChange={setReferenceCm}
                scaleCmPerPx={scaleCmPerPx}
                isCalibratingCanvas={toolMode === "calibrate"}
                onStartTwoClickRuler={() => {
                  setCalibrationMethod("manual_2click");
                  setCalibPoints(null);
                  setPendingCalibStart(null);
                  setToolMode("calibrate");
                }}
                metricsPx={liveComputed.px}
                ratios={liveComputed.ratios}
                geometric={activeInstance.geometric_features}
                weightKg={weightKg}
                wasManuallyAdjusted={activeEdit.wasManual}
                savedMeasurementId={savedRecord?.id ?? null}
                onOpenSaveModal={() => {
                  setSaveError(null);
                  setSaveModalOpen(true);
                }}
                onDownloadPdf={handleDownloadPdf}
                onExportCsv={handleExportCsv}
              />
            ) : null}
          </div>
        </div>
      ) : null}

      <SaveMeasurementModal
        open={saveModalOpen}
        initialBuffaloCode={prefillCode}
        isSubmitting={isSaving}
        errorMessage={saveError}
        savedRecord={savedRecord}
        onClose={() => setSaveModalOpen(false)}
        onSubmit={(vals) => void handleSaveSubmit(vals)}
      />
    </div>
  );
}
