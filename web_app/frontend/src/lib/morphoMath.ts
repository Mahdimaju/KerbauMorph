import type {
  AnatomicalLines,
  AnatomicalMetricsPx,
  AnatomicalRatios,
  DorsalLines,
  Point2D,
} from "./types";

export function euclideanPx(p1: Point2D, p2: Point2D): number {
  return Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
}

/**
 * Ramanujan ellipse perimeter approximation for chest circumference proxy
 * matching backend morpho_engine.py (cross-section aspect ratio b/a = 0.60).
 */
export function computeRamanujanCC(cdPx: number): number {
  const a = cdPx / 2.0;
  const b = 0.6 * a;
  const h = ((a - b) ** 2) / ((a + b) ** 2 + 1e-8);
  return Math.PI * (a + b) * (1.0 + (3.0 * h) / (10.0 + Math.sqrt(4.0 - 3.0 * h)));
}

export function roundNum(val: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

export function recomputeMetricsFromLines(
  lateralLines: AnatomicalLines,
  dorsalLines: DorsalLines | null
): { px: AnatomicalMetricsPx; ratios: AnatomicalRatios } {
  const wh = Math.max(euclideanPx(lateralLines.WH[0], lateralLines.WH[1]), 1.0);
  const hh = Math.max(euclideanPx(lateralLines.HH[0], lateralLines.HH[1]), 1.0);
  const bl = Math.max(euclideanPx(lateralLines.BL[0], lateralLines.BL[1]), 1.0);
  const cd = Math.max(euclideanPx(lateralLines.CD[0], lateralLines.CD[1]), 1.0);
  const ccProxy = computeRamanujanCC(cd);
  const cbw = Math.max(euclideanPx(lateralLines.CBW[0], lateralLines.CBW[1]), 1.0);
  const cbcProxy = Math.PI * cbw;

  let cw: number | null = null;
  let hw: number | null = null;
  let cwToHw: number | null = null;
  if (dorsalLines) {
    cw = roundNum(Math.max(euclideanPx(dorsalLines.CW[0], dorsalLines.CW[1]), 1.0), 2);
    hw = roundNum(Math.max(euclideanPx(dorsalLines.HW[0], dorsalLines.HW[1]), 1.0), 2);
    cwToHw = roundNum(cw / (hw + 1e-6), 4);
  }

  return {
    px: {
      WH: roundNum(wh, 2),
      HH: roundNum(hh, 2),
      BL: roundNum(bl, 2),
      CD: roundNum(cd, 2),
      CC_proxy: roundNum(ccProxy, 2),
      CBW: roundNum(cbw, 2),
      CBC_proxy: roundNum(cbcProxy, 2),
      CW: cw,
      HW: hw,
    },
    ratios: {
      BL_to_WH: roundNum(bl / (wh + 1e-6), 4),
      HH_to_WH: roundNum(hh / (wh + 1e-6), 4),
      CD_to_WH: roundNum(cd / (wh + 1e-6), 4),
      CC_proxy_to_WH: roundNum(ccProxy / (wh + 1e-6), 4),
      CBW_to_WH: roundNum(cbw / (wh + 1e-6), 4),
      CBC_proxy_to_WH: roundNum(cbcProxy / (wh + 1e-6), 4),
      CW_to_HW: cwToHw,
    },
  };
}

/**
 * Modified Schaeffer indicative weight formula (cm -> kg) for lateral calibrated views.
 * Always presented with a 2D geometry disclaimer.
 */
export function computeSchaefferWeightKg(
  blCm: number | null,
  ccProxyCm: number | null
): number | null {
  if (blCm === null || ccProxyCm === null || blCm <= 0 || ccProxyCm <= 0) {
    return null;
  }
  return roundNum((ccProxyCm * ccProxyCm * blCm) / 10815.0, 1);
}

export function fmtVal(val: number | null | undefined, decimals = 1): string {
  if (val === null || val === undefined || Number.isNaN(val)) {
    return "-";
  }
  return val.toFixed(decimals).replace(".", ",");
}

export function formatShortDate(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(dt);
}

export function formatDateTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(dt);
}

export function triggerSingleSessionCsvDownload(args: {
  filename: string;
  viewMode: "lateral" | "dorsal";
  facingDir: string;
  screeningCategory: string;
  screeningConfidence: number;
  calibrationMethod: string;
  scaleCmPerPx: number | null;
  wasManual: boolean;
  px: AnatomicalMetricsPx;
  ratios: AnatomicalRatios;
  weightKg: number | null;
}): void {
  const s = args.scaleCmPerPx;
  const toCm = (v: number | null) => (s && v !== null ? (v * s).toFixed(2) : "");
  const headers = [
    "filename",
    "view_mode",
    "facing_dir",
    "screening_category",
    "screening_confidence",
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
  ];
  const row = [
    args.filename,
    args.viewMode,
    args.facingDir,
    args.screeningCategory,
    args.screeningConfidence.toFixed(4),
    args.calibrationMethod,
    s ? s.toFixed(6) : "",
    args.wasManual ? "1" : "0",
    args.px.WH,
    args.px.HH,
    args.px.BL,
    args.px.CD,
    args.px.CC_proxy,
    args.px.CBW,
    args.px.CBC_proxy,
    args.px.CW ?? "",
    args.px.HW ?? "",
    toCm(args.px.WH),
    toCm(args.px.HH),
    toCm(args.px.BL),
    toCm(args.px.CD),
    toCm(args.px.CC_proxy),
    toCm(args.px.CBW),
    toCm(args.px.CBC_proxy),
    toCm(args.px.CW),
    toCm(args.px.HW),
    args.ratios.BL_to_WH,
    args.ratios.HH_to_WH,
    args.ratios.CD_to_WH,
    args.ratios.CC_proxy_to_WH,
    args.ratios.CBW_to_WH,
    args.ratios.CBC_proxy_to_WH,
    args.ratios.CW_to_HW ?? "",
    args.weightKg ?? "",
  ];
  const csvStr = "\ufeff" + headers.join(",") + "\n" + row.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(",") + "\n";
  const blob = new Blob([csvStr], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `kerbaumorph_${args.filename.replace(/\.[^.]+$/, "")}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
