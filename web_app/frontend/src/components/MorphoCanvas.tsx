"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import {
  ArrowCounterClockwise,
  ArrowsHorizontal,
  ArrowsOutSimple,
  Crosshair,
  DownloadSimple,
  Eye,
  EyeSlash,
  HandPointing,
  MagnifyingGlassMinus,
  MagnifyingGlassPlus,
  Ruler,
} from "@phosphor-icons/react";
import { euclideanPx, fmtVal } from "@/lib/morphoMath";
import type {
  AnatomicalLines,
  CalibrationResult,
  DorsalLines,
  InstanceResult,
  Point2D,
  ViewMode,
} from "@/lib/types";

export interface MorphoCanvasHandle {
  exportAnnotatedBlob: () => Promise<Blob | null>;
  downloadAnnotatedPng: () => void;
}

export type CanvasToolMode = "inspect" | "calibrate" | "edit";

export type EditableLineKey = "WH" | "HH" | "BL" | "CD" | "CBW" | "CW" | "HW";

interface MorphoCanvasProps {
  imageSrc: string;
  imageWidth: number;
  imageHeight: number;
  viewMode: ViewMode;
  instances: InstanceResult[];
  activeInstanceId: number;
  activeLateralLines: AnatomicalLines | null;
  activeDorsalLines: DorsalLines | null;
  arucoCalibration: CalibrationResult | null;
  calibrationPoints: [Point2D, Point2D] | null;
  pendingCalibStart: Point2D | null;
  scaleCmPerPx: number | null;
  wasManuallyAdjusted: boolean;
  toolMode: CanvasToolMode;
  canFlipFacing: boolean;
  onToolModeChange: (mode: CanvasToolMode) => void;
  onSelectInstance: (instanceId: number) => void;
  onUpdateEndpoint: (key: EditableLineKey, endIdx: 0 | 1, pt: Point2D) => void;
  onCalibrationPointsChange: (pts: [Point2D, Point2D] | null, pending: Point2D | null) => void;
  onFlipFacing: () => void;
  onResetToAi: () => void;
}

const LINE_COLORS: Record<EditableLineKey, string> = {
  WH: "#FFE135",
  HH: "#4ADE80",
  BL: "#FFFFFF",
  CD: "#FF9F1C",
  CBW: "#F472B6",
  CW: "#FFE135",
  HW: "#4ADE80",
};

const LINE_LABELS: Record<EditableLineKey, string> = {
  WH: "WH",
  HH: "HH",
  BL: "BL",
  CD: "CD (CC)",
  CBW: "CBW",
  CW: "CW",
  HW: "HW",
};

const ENDPOINT_HUMAN_NAMES: Record<EditableLineKey, [string, string]> = {
  WH: ["WH Puncak Pundak", "WH Kuku Depan"],
  HH: ["HH Puncak Pinggul", "HH Kuku Belakang"],
  BL: ["BL Ujung Bahu", "BL Tulang Duduk"],
  CD: ["CD Punggung Dada", "CD Dasar Dada"],
  CBW: ["CBW Sisi Kiri", "CBW Sisi Kanan"],
  CW: ["CW Dada Kiri", "CW Dada Kanan"],
  HW: ["HW Pinggul Kiri", "HW Pinggul Kanan"],
};

const HALO_COLOR = "#0A0F0E";
const RULER_COLOR = "#38BDF8";
const CONTOUR_COLOR = "#6EE7B7";

function drawArrowSegment(
  ctx: CanvasRenderingContext2D,
  p1: [number, number],
  p2: [number, number],
  color: string,
  label: string,
  lineScale = 1
) {
  const dx = p2[0] - p1[0];
  const dy = p2[1] - p1[1];
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return;
  const angle = Math.atan2(dy, dx);
  const headLen = Math.min(12 * lineScale, Math.max(6 * lineScale, dist * 0.14));

  const drawHead = (tip: [number, number], dirAngle: number, strokeCol: string, width: number) => {
    ctx.beginPath();
    ctx.moveTo(tip[0], tip[1]);
    ctx.lineTo(
      tip[0] - headLen * Math.cos(dirAngle - Math.PI / 6),
      tip[1] - headLen * Math.sin(dirAngle - Math.PI / 6)
    );
    ctx.moveTo(tip[0], tip[1]);
    ctx.lineTo(
      tip[0] - headLen * Math.cos(dirAngle + Math.PI / 6),
      tip[1] - headLen * Math.sin(dirAngle + Math.PI / 6)
    );
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.stroke();
  };

  // 1. Dark outline halo for WCAG legibility over mud, water, and grass
  ctx.beginPath();
  ctx.moveTo(p1[0], p1[1]);
  ctx.lineTo(p2[0], p2[1]);
  ctx.strokeStyle = HALO_COLOR;
  ctx.lineWidth = 5 * lineScale;
  ctx.lineCap = "round";
  ctx.stroke();
  drawHead(p2, angle, HALO_COLOR, 4.6 * lineScale);
  drawHead(p1, angle + Math.PI, HALO_COLOR, 4.6 * lineScale);

  // 2. High-contrast anatomical vector stroke
  ctx.beginPath();
  ctx.moveTo(p1[0], p1[1]);
  ctx.lineTo(p2[0], p2[1]);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4 * lineScale;
  ctx.stroke();
  drawHead(p2, angle, color, 2.2 * lineScale);
  drawHead(p1, angle + Math.PI, color, 2.2 * lineScale);

  // 3. Label chip with opaque dark backdrop
  const mx = (p1[0] + p2[0]) / 2;
  const my = (p1[1] + p2[1]) / 2;
  const fontSize = Math.round(11.5 * lineScale);
  ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, monospace`;
  const textW = ctx.measureText(label).width;
  const padX = 5 * lineScale;
  const padY = 3 * lineScale;
  const boxW = textW + padX * 2;
  const boxH = fontSize + padY * 2;
  const bx = mx + 6 * lineScale;
  const by = my - boxH - 3 * lineScale;

  ctx.fillStyle = "rgba(10, 15, 14, 0.88)";
  ctx.beginPath();
  ctx.roundRect(bx, by, boxW, boxH, 4 * lineScale);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1 * lineScale;
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.textBaseline = "middle";
  ctx.fillText(label, bx + padX, by + boxH / 2 + 0.5);
}

function pointInPolygon(pt: Point2D, poly: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersect =
      yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export const MorphoCanvas = forwardRef<MorphoCanvasHandle, MorphoCanvasProps>(function MorphoCanvas(
  {
    imageSrc,
    imageWidth,
    imageHeight,
    viewMode,
    instances,
    activeInstanceId,
    activeLateralLines,
    activeDorsalLines,
    arucoCalibration,
    calibrationPoints,
    pendingCalibStart,
    scaleCmPerPx,
    wasManuallyAdjusted,
    toolMode,
    canFlipFacing,
    onToolModeChange,
    onSelectInstance,
    onUpdateEndpoint,
    onCalibrationPointsChange,
    onFlipFacing,
    onResetToAi,
  },
  ref
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [imgLoaded, setImgLoaded] = useState(false);
  const [stageSize, setStageSize] = useState({ width: 800, height: 520 });
  const [showMask, setShowMask] = useState(true);
  const [showArrows, setShowArrows] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [hoverImgPt, setHoverImgPt] = useState<Point2D | null>(null);
  const [selectedEndpoint, setSelectedEndpoint] = useState<{
    key: EditableLineKey;
    endIdx: 0 | 1;
  }>({ key: "WH", endIdx: 0 });

  const dragRef = useRef<
    | { kind: "none" }
    | { kind: "pan"; startClientX: number; startClientY: number; startPanX: number; startPanY: number }
    | { kind: "endpoint"; key: EditableLineKey; endIdx: 0 | 1; isTouch: boolean; imgPt: Point2D; screenPt: [number, number] }
  >({ kind: "none" });
  const [activeLoupe, setActiveLoupe] = useState<{
    imgPt: Point2D;
    screenPt: [number, number];
  } | null>(null);

  // Load image into HTMLImageElement
  useEffect(() => {
    setImgLoaded(false);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      imgRef.current = img;
      setImgLoaded(true);
      setZoom(1);
      setPan({ x: 0, y: 0 });
    };
    img.src = imageSrc;
    return () => {
      img.onload = null;
    };
  }, [imageSrc]);

  // Reset selected keyboard endpoint when view mode changes
  useEffect(() => {
    setSelectedEndpoint(viewMode === "dorsal" ? { key: "CW", endIdx: 0 } : { key: "WH", endIdx: 0 });
  }, [viewMode]);

  // Track responsive canvas stage container dimensions
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      const w = Math.max(280, Math.round(rect.width));
      const aspect = imageHeight > 0 && imageWidth > 0 ? imageHeight / imageWidth : 0.66;
      const idealH = Math.round(w * aspect);
      const clampedH = Math.max(300, Math.min(idealH, 600));
      setStageSize({ width: w, height: clampedH });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [imageWidth, imageHeight]);

  // Compute fit-to-stage base transform
  const getTransform = useCallback(() => {
    const pad = 16;
    const availW = Math.max(100, stageSize.width - pad * 2);
    const availH = Math.max(100, stageSize.height - pad * 2);
    const baseScale = Math.min(availW / Math.max(imageWidth, 1), availH / Math.max(imageHeight, 1));
    const scale = baseScale * zoom;
    const drawW = imageWidth * scale;
    const drawH = imageHeight * scale;
    const offsetX = (stageSize.width - drawW) / 2 + pan.x;
    const offsetY = (stageSize.height - drawH) / 2 + pan.y;
    return { scale, offsetX, offsetY, drawW, drawH };
  }, [stageSize, imageWidth, imageHeight, zoom, pan]);

  const imgToScreen = useCallback(
    (pt: Point2D): [number, number] => {
      const { scale, offsetX, offsetY } = getTransform();
      return [offsetX + pt[0] * scale, offsetY + pt[1] * scale];
    },
    [getTransform]
  );

  const screenToImg = useCallback(
    (sx: number, sy: number): Point2D => {
      const { scale, offsetX, offsetY } = getTransform();
      const ix = Math.max(0, Math.min(imageWidth, Math.round((sx - offsetX) / scale)));
      const iy = Math.max(0, Math.min(imageHeight, Math.round((sy - offsetY) / scale)));
      return [ix, iy];
    },
    [getTransform, imageWidth, imageHeight]
  );

  const getActiveLineEntries = useCallback((): Array<[EditableLineKey, [Point2D, Point2D]]> => {
    if (viewMode === "dorsal") {
      if (!activeDorsalLines) return [];
      return [
        ["CW", activeDorsalLines.CW],
        ["HW", activeDorsalLines.HW],
      ];
    }
    if (!activeLateralLines) return [];
    return [
      ["WH", activeLateralLines.WH],
      ["HH", activeLateralLines.HH],
      ["BL", activeLateralLines.BL],
      ["CD", activeLateralLines.CD],
      ["CBW", activeLateralLines.CBW],
    ];
  }, [viewMode, activeLateralLines, activeDorsalLines]);

  // Render full-resolution offscreen canvas for PNG download & PDF upload
  const renderExportCanvas = useCallback((): HTMLCanvasElement | null => {
    const img = imgRef.current;
    if (!img || !imgLoaded) return null;
    const off = document.createElement("canvas");
    off.width = imageWidth;
    off.height = imageHeight;
    const ctx = off.getContext("2d");
    if (!ctx) return null;

    ctx.drawImage(img, 0, 0, imageWidth, imageHeight);
    const lineScale = Math.max(0.85, Math.min(1.4, imageWidth / 820));

    const activeInst = instances.find((i) => i.instance_id === activeInstanceId);
    if (showMask && activeInst && activeInst.contour_polygon.length >= 3) {
      ctx.beginPath();
      activeInst.contour_polygon.forEach(([x, y], idx) => {
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.fillStyle = "rgba(20, 92, 79, 0.22)";
      ctx.fill();
      ctx.strokeStyle = CONTOUR_COLOR;
      ctx.lineWidth = 2.2 * lineScale;
      ctx.stroke();
    }

    if (showArrows) {
      for (const [key, seg] of getActiveLineEntries()) {
        drawArrowSegment(ctx, seg[0], seg[1], LINE_COLORS[key], LINE_LABELS[key], lineScale);
      }
    }

    if (calibrationPoints) {
      const dist = euclideanPx(calibrationPoints[0], calibrationPoints[1]);
      drawArrowSegment(
        ctx,
        calibrationPoints[0],
        calibrationPoints[1],
        RULER_COLOR,
        scaleCmPerPx ? `${fmtVal(dist * scaleCmPerPx, 1)} cm` : `${fmtVal(dist, 1)} px`,
        lineScale
      );
    }

    // Bottom info legend strip
    const barH = Math.round(32 * lineScale);
    ctx.fillStyle = "rgba(19, 25, 24, 0.86)";
    ctx.fillRect(0, imageHeight - barH, imageWidth, barH);
    ctx.fillStyle = "#EDF2F0";
    ctx.font = `600 ${Math.round(12 * lineScale)}px system-ui, sans-serif`;
    ctx.textBaseline = "middle";
    const modeTxt = viewMode === "dorsal" ? "Mode: Tampak Atas (CW, HW)" : "Mode: Tampak Samping (WH, HH, BL, CD, CBW)";
    const scaleTxt = scaleCmPerPx ? `Skala: ${scaleCmPerPx.toFixed(4)} cm/px` : "Skala: piksel (rasio bebas skala)";
    const adjTxt = wasManuallyAdjusted ? " | Disesuaikan Manual" : " | Otomatis AI";
    ctx.fillText(`KerbauMorph AI  |  ${modeTxt}  |  ${scaleTxt}${adjTxt}`, 12 * lineScale, imageHeight - barH / 2);

    return off;
  }, [
    imgLoaded,
    imageWidth,
    imageHeight,
    instances,
    activeInstanceId,
    showMask,
    showArrows,
    getActiveLineEntries,
    calibrationPoints,
    scaleCmPerPx,
    viewMode,
    wasManuallyAdjusted,
  ]);

  useImperativeHandle(
    ref,
    () => ({
      exportAnnotatedBlob: () =>
        new Promise((resolve) => {
          const off = renderExportCanvas();
          if (!off) return resolve(null);
          off.toBlob((blob) => resolve(blob), "image/png");
        }),
      downloadAnnotatedPng: () => {
        const off = renderExportCanvas();
        if (!off) return;
        const url = off.toDataURL("image/png");
        const a = document.createElement("a");
        a.href = url;
        a.download = `kerbaumorph_anotasi_${viewMode}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      },
    }),
    [renderExportCanvas, viewMode]
  );

  // Main interactive canvas draw loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(stageSize.width * dpr);
    canvas.height = Math.round(stageSize.height * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#131918";
    ctx.fillRect(0, 0, stageSize.width, stageSize.height);

    const img = imgRef.current;
    if (!img || !imgLoaded) return;

    const { offsetX, offsetY, drawW, drawH } = getTransform();
    ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

    // 1. Segmentation silhouettes & multi-buffalo tags
    if (showMask) {
      for (const inst of instances) {
        const isActive = inst.instance_id === activeInstanceId;
        if (inst.contour_polygon.length >= 3) {
          ctx.beginPath();
          inst.contour_polygon.forEach((pt, idx) => {
            const [sx, sy] = imgToScreen(pt);
            if (idx === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
          });
          ctx.closePath();
          if (isActive) {
            ctx.fillStyle = "rgba(20, 92, 79, 0.22)";
            ctx.fill();
            ctx.strokeStyle = CONTOUR_COLOR;
            ctx.lineWidth = 2.2;
          } else {
            ctx.fillStyle = "rgba(237, 242, 240, 0.08)";
            ctx.fill();
            ctx.strokeStyle = "rgba(237, 242, 240, 0.55)";
            ctx.lineWidth = 1.4;
          }
          ctx.stroke();
        }

        // Individual number badge when multiple buffaloes exist
        if (instances.length > 1) {
          const [bx, by] = imgToScreen([inst.bbox[0], inst.bbox[1]]);
          const label = `#${inst.instance_id}`;
          ctx.font = "600 11px ui-monospace, monospace";
          const tw = ctx.measureText(label).width + 10;
          const tx = Math.max(6, bx);
          const ty = Math.max(6, by - 22);
          ctx.fillStyle = isActive ? "#145C4F" : "rgba(19, 25, 24, 0.85)";
          ctx.beginPath();
          ctx.roundRect(tx, ty, tw, 18, 4);
          ctx.fill();
          ctx.strokeStyle = isActive ? CONTOUR_COLOR : "rgba(237, 242, 240, 0.55)";
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = "#FFFFFF";
          ctx.textBaseline = "middle";
          ctx.fillText(label, tx + 5, ty + 9.5);
        }
      }
    }

    // 2. ArUco marker overlay if detected
    if (arucoCalibration?.detected && arucoCalibration.marker_corners?.length === 4) {
      ctx.beginPath();
      arucoCalibration.marker_corners.forEach(([x, y], idx) => {
        const [sx, sy] = imgToScreen([x, y]);
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.closePath();
      ctx.strokeStyle = RULER_COLOR;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      const [mx, my] = imgToScreen([
        arucoCalibration.marker_corners[0][0],
        arucoCalibration.marker_corners[0][1],
      ]);
      ctx.fillStyle = "rgba(10, 15, 14, 0.88)";
      ctx.beginPath();
      ctx.roundRect(mx, Math.max(6, my - 22), 116, 18, 4);
      ctx.fill();
      ctx.fillStyle = RULER_COLOR;
      ctx.font = "600 11px ui-monospace, monospace";
      ctx.textBaseline = "middle";
      ctx.fillText(
        `ArUco #${arucoCalibration.marker_id ?? 0} (${arucoCalibration.reference_cm ?? 20} cm)`,
        mx + 5,
        Math.max(6, my - 22) + 9.5
      );
    }

    // 3. Anatomical measurement arrows
    if (showArrows) {
      for (const [key, seg] of getActiveLineEntries()) {
        const s1 = imgToScreen(seg[0]);
        const s2 = imgToScreen(seg[1]);
        drawArrowSegment(ctx, s1, s2, LINE_COLORS[key], LINE_LABELS[key], 1);
      }
    }

    // 4. 2-Click calibration ruler overlay
    const rulerPair: [Point2D, Point2D] | null =
      calibrationPoints ?? (pendingCalibStart && hoverImgPt ? [pendingCalibStart, hoverImgPt] : null);
    if (rulerPair) {
      const s1 = imgToScreen(rulerPair[0]);
      const s2 = imgToScreen(rulerPair[1]);
      const dist = euclideanPx(rulerPair[0], rulerPair[1]);
      const label =
        calibrationPoints && scaleCmPerPx
          ? `${fmtVal(dist * scaleCmPerPx, 1)} cm (${fmtVal(dist, 0)} px)`
          : `${fmtVal(dist, 1)} px`;
      drawArrowSegment(ctx, s1, s2, RULER_COLOR, label, 1);

      for (const sp of [s1, s2]) {
        ctx.beginPath();
        ctx.arc(sp[0], sp[1], 6, 0, Math.PI * 2);
        ctx.fillStyle = RULER_COLOR;
        ctx.fill();
        ctx.strokeStyle = HALO_COLOR;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    } else if (pendingCalibStart) {
      const s1 = imgToScreen(pendingCalibStart);
      ctx.beginPath();
      ctx.arc(s1[0], s1[1], 7, 0, Math.PI * 2);
      ctx.fillStyle = RULER_COLOR;
      ctx.fill();
      ctx.strokeStyle = HALO_COLOR;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // 5. Draggable landmark endpoint handles in Edit mode
    if (toolMode === "edit" && showArrows) {
      for (const [key, seg] of getActiveLineEntries()) {
        const col = LINE_COLORS[key];
        ([0, 1] as const).forEach((endIdx) => {
          const [sx, sy] = imgToScreen(seg[endIdx]);
          const isSelected = selectedEndpoint.key === key && selectedEndpoint.endIdx === endIdx;
          ctx.beginPath();
          ctx.arc(sx, sy, isSelected ? 8.5 : 7, 0, Math.PI * 2);
          ctx.fillStyle = col;
          ctx.fill();
          ctx.strokeStyle = HALO_COLOR;
          ctx.lineWidth = 2.4;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(sx, sy, isSelected ? 11.5 : 9, 0, Math.PI * 2);
          ctx.strokeStyle = isSelected ? RULER_COLOR : "rgba(255,255,255,0.85)";
          ctx.lineWidth = isSelected ? 2 : 1.2;
          ctx.stroke();
        });
      }
    }

    // 6. Touch loupe magnifier while dragging an endpoint on touchscreens
    if (activeLoupe && img) {
      const [lx, ly] = activeLoupe.screenPt;
      const loupeR = 38;
      const cx = Math.max(loupeR + 8, Math.min(stageSize.width - loupeR - 8, lx));
      const cy = Math.max(loupeR + 8, ly - 74);

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, loupeR, 0, Math.PI * 2);
      ctx.clip();
      const sampleR = 26;
      const [ix, iy] = activeLoupe.imgPt;
      ctx.drawImage(
        img,
        ix - sampleR,
        iy - sampleR,
        sampleR * 2,
        sampleR * 2,
        cx - loupeR,
        cy - loupeR,
        loupeR * 2,
        loupeR * 2
      );
      // Crosshair in loupe
      ctx.strokeStyle = RULER_COLOR;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy);
      ctx.lineTo(cx + 12, cy);
      ctx.moveTo(cx, cy - 12);
      ctx.lineTo(cx, cy + 12);
      ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(cx, cy, loupeR, 0, Math.PI * 2);
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
  }, [
    stageSize,
    imgLoaded,
    getTransform,
    showMask,
    showArrows,
    instances,
    activeInstanceId,
    arucoCalibration,
    getActiveLineEntries,
    imgToScreen,
    calibrationPoints,
    pendingCalibStart,
    hoverImgPt,
    scaleCmPerPx,
    toolMode,
    selectedEndpoint,
    activeLoupe,
  ]);

  // Keyboard shortcuts when canvas or controls are focused (R-32)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.key === "Escape") {
        if (toolMode === "calibrate") {
          onCalibrationPointsChange(calibrationPoints, null);
          onToolModeChange("inspect");
        }
        return;
      }
      if ((e.key === "f" || e.key === "F") && canFlipFacing && viewMode === "lateral") {
        e.preventDefault();
        onFlipFacing();
        return;
      }
      if ((e.key === "r" || e.key === "R") && wasManuallyAdjusted) {
        e.preventDefault();
        onResetToAi();
        return;
      }
      if (toolMode === "edit" && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
        const entry = getActiveLineEntries().find(([k]) => k === selectedEndpoint.key);
        if (!entry) return;
        e.preventDefault();
        const step = e.shiftKey ? 5 : 1;
        const cur = entry[1][selectedEndpoint.endIdx];
        const nx =
          cur[0] + (e.key === "ArrowRight" ? step : e.key === "ArrowLeft" ? -step : 0);
        const ny =
          cur[1] + (e.key === "ArrowDown" ? step : e.key === "ArrowUp" ? -step : 0);
        onUpdateEndpoint(selectedEndpoint.key, selectedEndpoint.endIdx, [
          Math.max(0, Math.min(imageWidth, nx)),
          Math.max(0, Math.min(imageHeight, ny)),
        ]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    toolMode,
    calibrationPoints,
    onCalibrationPointsChange,
    onToolModeChange,
    canFlipFacing,
    viewMode,
    onFlipFacing,
    wasManuallyAdjusted,
    onResetToAi,
    getActiveLineEntries,
    selectedEndpoint,
    onUpdateEndpoint,
    imageWidth,
    imageHeight,
  ]);

  const getLocalScreenCoords = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const [sx, sy] = getLocalScreenCoords(e);
    const imgPt = screenToImg(sx, sy);

    if (toolMode === "calibrate") {
      if (!pendingCalibStart) {
        onCalibrationPointsChange(null, imgPt);
      } else {
        const dist = euclideanPx(pendingCalibStart, imgPt);
        if (dist >= 4) {
          onCalibrationPointsChange([pendingCalibStart, imgPt], null);
          onToolModeChange("inspect");
        }
      }
      return;
    }

    if (toolMode === "edit" && showArrows) {
      const hitRadius = e.pointerType === "touch" ? 26 : 16;
      let bestMatch: { key: EditableLineKey; endIdx: 0 | 1; dist: number } | null = null;
      for (const [key, seg] of getActiveLineEntries()) {
        ([0, 1] as const).forEach((endIdx) => {
          const [ex, ey] = imgToScreen(seg[endIdx]);
          const d = Math.hypot(ex - sx, ey - sy);
          if (d <= hitRadius && (!bestMatch || d < bestMatch.dist)) {
            bestMatch = { key, endIdx, dist: d };
          }
        });
      }
      if (bestMatch !== null) {
        const found: { key: EditableLineKey; endIdx: 0 | 1 } = bestMatch;
        e.currentTarget.setPointerCapture(e.pointerId);
        setSelectedEndpoint({ key: found.key, endIdx: found.endIdx });
        dragRef.current = {
          kind: "endpoint",
          key: found.key,
          endIdx: found.endIdx,
          isTouch: e.pointerType === "touch",
          imgPt,
          screenPt: [sx, sy],
        };
        if (e.pointerType === "touch") {
          setActiveLoupe({ imgPt, screenPt: [sx, sy] });
        }
        return;
      }
    }

    // In inspect mode (or click outside handle), check if user clicked another buffalo silhouette
    if (toolMode === "inspect" && instances.length > 1) {
      for (const inst of instances) {
        if (inst.contour_polygon.length >= 3 && pointInPolygon(imgPt, inst.contour_polygon)) {
          if (inst.instance_id !== activeInstanceId) {
            onSelectInstance(inst.instance_id);
            return;
          }
        }
      }
    }

    // Otherwise start pan when zoomed in
    if (zoom > 1) {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = {
        kind: "pan",
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanX: pan.x,
        startPanY: pan.y,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const [sx, sy] = getLocalScreenCoords(e);
    const imgPt = screenToImg(sx, sy);

    if (toolMode === "calibrate" && pendingCalibStart) {
      setHoverImgPt(imgPt);
      return;
    }

    if (dragRef.current.kind === "endpoint") {
      onUpdateEndpoint(dragRef.current.key, dragRef.current.endIdx, imgPt);
      if (dragRef.current.isTouch) {
        setActiveLoupe({ imgPt, screenPt: [sx, sy] });
      }
      return;
    }

    if (dragRef.current.kind === "pan") {
      const dx = e.clientX - dragRef.current.startClientX;
      const dy = e.clientY - dragRef.current.startClientY;
      setPan({ x: dragRef.current.startPanX + dx, y: dragRef.current.startPanY + dy });
    }
  };

  const handlePointerUp = () => {
    dragRef.current = { kind: "none" };
    setActiveLoupe(null);
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (!e.ctrlKey && Math.abs(e.deltaY) < 4) return;
    e.preventDefault();
    setZoom((z) => {
      const next = e.deltaY < 0 ? z * 1.15 : z / 1.15;
      const clamped = Math.max(1, Math.min(4, Number(next.toFixed(2))));
      if (clamped === 1) setPan({ x: 0, y: 0 });
      return clamped;
    });
  };

  const nudgeSelectedEndpoint = (dx: number, dy: number) => {
    const entry = getActiveLineEntries().find(([k]) => k === selectedEndpoint.key);
    if (!entry) return;
    const cur = entry[1][selectedEndpoint.endIdx];
    onUpdateEndpoint(selectedEndpoint.key, selectedEndpoint.endIdx, [
      Math.max(0, Math.min(imageWidth, cur[0] + dx)),
      Math.max(0, Math.min(imageHeight, cur[1] + dy)),
    ]);
  };

  const canvasCursorClass =
    toolMode === "calibrate"
      ? "cursor-crosshair"
      : toolMode === "edit"
      ? "cursor-pointer"
      : zoom > 1
      ? "cursor-grab active:cursor-grabbing"
      : "cursor-default";

  const activeEntries = getActiveLineEntries();

  return (
    <div className="canvas-stage overflow-hidden rounded-[12px] border border-[#24322E] bg-[var(--bg-canvas-stage)] text-[var(--text-on-stage)]">
      {/* Top optical toolbar */}
      <div
        role="toolbar"
        aria-label="Alat kanvas pengukuran"
        className="flex flex-wrap items-center justify-between gap-2 border-b border-[#24322E] bg-[#192220] px-3 py-2"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={showMask}
            onClick={() => setShowMask((v) => !v)}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] border px-3 text-xs font-medium transition-colors ${
              showMask
                ? "border-[#6EE7B7]/60 bg-[#145C4F] text-white"
                : "border-[#364742] bg-[#131918] text-[var(--text-on-stage-muted)] hover:text-white"
            }`}
          >
            {showMask ? <Eye size={16} aria-hidden="true" /> : <EyeSlash size={16} aria-hidden="true" />}
            Masker
          </button>

          <button
            type="button"
            aria-pressed={showArrows}
            onClick={() => setShowArrows((v) => !v)}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] border px-3 text-xs font-medium transition-colors ${
              showArrows
                ? "border-[#6EE7B7]/60 bg-[#145C4F] text-white"
                : "border-[#364742] bg-[#131918] text-[var(--text-on-stage-muted)] hover:text-white"
            }`}
          >
            <Crosshair size={16} aria-hidden="true" />
            Panah
          </button>

          {viewMode === "lateral" ? (
            <button
              type="button"
              disabled={!canFlipFacing}
              onClick={onFlipFacing}
              title="Balik arah hadap kerbau (Pintasan: F)"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] border border-[#364742] bg-[#131918] px-3 text-xs font-medium text-[var(--text-on-stage)] transition-colors hover:border-[#6EE7B7] hover:bg-[#1E2B28] disabled:opacity-45"
            >
              <ArrowsHorizontal size={16} aria-hidden="true" />
              Balik Arah
            </button>
          ) : null}

          <button
            type="button"
            aria-pressed={toolMode === "calibrate"}
            onClick={() => {
              if (toolMode === "calibrate") {
                onCalibrationPointsChange(calibrationPoints, null);
                onToolModeChange("inspect");
              } else {
                onCalibrationPointsChange(null, null);
                onToolModeChange("calibrate");
              }
            }}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] border px-3 text-xs font-semibold transition-colors ${
              toolMode === "calibrate"
                ? "border-[#FBBF24] bg-[#9A4407] text-white"
                : "border-[#364742] bg-[#131918] text-[var(--text-on-stage)] hover:border-[#38BDF8]"
            }`}
          >
            <Ruler size={16} aria-hidden="true" />
            2-Klik (cm)
          </button>

          <button
            type="button"
            aria-pressed={toolMode === "edit"}
            onClick={() => onToolModeChange(toolMode === "edit" ? "inspect" : "edit")}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] border px-3 text-xs font-semibold transition-colors ${
              toolMode === "edit"
                ? "border-[#38BDF8] bg-[#284B63] text-white"
                : "border-[#364742] bg-[#131918] text-[var(--text-on-stage)] hover:border-[#38BDF8]"
            }`}
          >
            <HandPointing size={16} aria-hidden="true" />
            Geser Titik
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {wasManuallyAdjusted ? (
            <button
              type="button"
              onClick={onResetToAi}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] border border-[#FBBF24]/50 bg-[#2C1E0B] px-3 text-xs font-medium text-[#FEF3C7] transition-colors hover:bg-[#3F2A0F]"
            >
              <ArrowCounterClockwise size={16} aria-hidden="true" />
              Reset ke Hasil AI
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => {
              const off = renderExportCanvas();
              if (!off) return;
              const url = off.toDataURL("image/png");
              const a = document.createElement("a");
              a.href = url;
              a.download = `kerbaumorph_anotasi_${viewMode}.png`;
              document.body.appendChild(a);
              a.click();
              a.remove();
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] border border-[#364742] bg-[#131918] px-3 text-xs font-medium text-[var(--text-on-stage)] transition-colors hover:border-[#6EE7B7] hover:bg-[#1E2B28]"
          >
            <DownloadSimple size={16} aria-hidden="true" />
            Unduh PNG
          </button>
        </div>
      </div>

      {/* Contextual guidance strip when Calibrate or Edit mode is active */}
      {toolMode === "calibrate" ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 border-b border-[#9A4407]/40 bg-[#2A1908] px-3.5 py-2 text-xs text-[#FEF3C7]"
        >
          <span>
            {!pendingCalibStart
              ? "Mode Kalibrasi 2-Klik: Klik Titik A pada salah satu ujung objek acuan di foto."
              : "Titik A terkunci. Sekarang klik Titik B pada ujung lainnya untuk mengukur panjang piksel."}
          </span>
          <button
            type="button"
            onClick={() => {
              onCalibrationPointsChange(calibrationPoints, null);
              onToolModeChange("inspect");
            }}
            className="min-h-[36px] rounded-[6px] border border-[#FEF3C7]/40 px-2.5 text-xs font-semibold text-[#FEF3C7] hover:bg-white/10"
          >
            Batal
          </button>
        </div>
      ) : null}

      {toolMode === "edit" ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 border-b border-[#38BDF8]/30 bg-[#142530] px-3.5 py-2 text-xs text-[#E3EDF4]"
        >
          <span>
            Mode Geser Titik: Seret lingkaran ujung panah di kanvas, atau pilih titik di bawah lalu geser dengan tombol panah keyboard.
          </span>
          <button
            type="button"
            onClick={() => onToolModeChange("inspect")}
            className="min-h-[36px] rounded-[6px] border border-[#E3EDF4]/40 px-2.5 text-xs font-semibold text-white hover:bg-white/10"
          >
            Selesai Geser
          </button>
        </div>
      ) : null}

      {/* Optical Viewport Canvas */}
      <div ref={containerRef} className="relative w-full select-none">
        <canvas
          ref={canvasRef}
          style={{ width: `${stageSize.width}px`, height: `${stageSize.height}px`, touchAction: toolMode === "edit" || toolMode === "calibrate" || zoom > 1 ? "none" : "pan-y" }}
          className={`block w-full ${canvasCursorClass}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
          aria-label="Kanvas interaktif visualisasi morfometrik kerbau"
        />
      </div>

      {/* Keyboard fine-tuning bar when Edit mode is active (R-32 accessibility fallback) */}
      {toolMode === "edit" && activeEntries.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-[#24322E] bg-[#17201E] px-3 py-2 text-xs">
          <label htmlFor="kb-endpoint-select" className="font-medium text-[var(--text-on-stage-muted)]">
            Titik aktif (Keyboard):
          </label>
          <select
            id="kb-endpoint-select"
            value={`${selectedEndpoint.key}:${selectedEndpoint.endIdx}`}
            onChange={(e) => {
              const [k, idx] = e.target.value.split(":");
              setSelectedEndpoint({ key: k as EditableLineKey, endIdx: Number(idx) as 0 | 1 });
            }}
            className="min-h-[38px] rounded-[6px] border border-[#364742] bg-[#131918] px-2.5 text-xs text-white"
          >
            {activeEntries.flatMap(([k]) => [
              <option key={`${k}:0`} value={`${k}:0`}>
                {ENDPOINT_HUMAN_NAMES[k][0]}
              </option>,
              <option key={`${k}:1`} value={`${k}:1`}>
                {ENDPOINT_HUMAN_NAMES[k][1]}
              </option>,
            ])}
          </select>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => nudgeSelectedEndpoint(-2, 0)}
              aria-label="Geser kiri 2 piksel"
              className="min-h-[38px] min-w-[38px] rounded-[6px] border border-[#364742] bg-[#131918] text-white hover:bg-[#24322E]"
            >
              Kiri
            </button>
            <button
              type="button"
              onClick={() => nudgeSelectedEndpoint(0, -2)}
              aria-label="Geser atas 2 piksel"
              className="min-h-[38px] min-w-[38px] rounded-[6px] border border-[#364742] bg-[#131918] px-2 text-white hover:bg-[#24322E]"
            >
              Atas
            </button>
            <button
              type="button"
              onClick={() => nudgeSelectedEndpoint(0, 2)}
              aria-label="Geser bawah 2 piksel"
              className="min-h-[38px] min-w-[38px] rounded-[6px] border border-[#364742] bg-[#131918] px-2 text-white hover:bg-[#24322E]"
            >
              Bawah
            </button>
            <button
              type="button"
              onClick={() => nudgeSelectedEndpoint(2, 0)}
              aria-label="Geser kanan 2 piksel"
              className="min-h-[38px] min-w-[38px] rounded-[6px] border border-[#364742] bg-[#131918] px-2 text-white hover:bg-[#24322E]"
            >
              Kanan
            </button>
          </div>
        </div>
      ) : null}

      {/* Bottom calibrated tick-scale footer & zoom controls */}
      <div className="tick-scale-strip flex flex-wrap items-center justify-between gap-2 border-t border-[#24322E] bg-[#192220] px-3 py-2 text-xs text-[var(--text-on-stage-muted)]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="num-tabular text-[var(--text-on-stage)]">
            {imageWidth} x {imageHeight} px
          </span>
          <span>
            Skala:{" "}
            <strong className="num-tabular font-medium text-[var(--text-on-stage)]">
              {scaleCmPerPx ? `${scaleCmPerPx.toFixed(4)} cm/px` : "Piksel (rasio bebas skala)"}
            </strong>
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Perkecil kanvas"
            onClick={() =>
              setZoom((z) => {
                const next = Math.max(1, Number((z - 0.25).toFixed(2)));
                if (next === 1) setPan({ x: 0, y: 0 });
                return next;
              })
            }
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-[6px] border border-[#364742] bg-[#131918] text-white hover:bg-[#24322E]"
          >
            <MagnifyingGlassMinus size={15} aria-hidden="true" />
          </button>
          <span className="num-tabular min-w-[48px] text-center text-[var(--text-on-stage)]">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            aria-label="Perbesar kanvas"
            onClick={() => setZoom((z) => Math.min(4, Number((z + 0.25).toFixed(2))))}
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-[6px] border border-[#364742] bg-[#131918] text-white hover:bg-[#24322E]"
          >
            <MagnifyingGlassPlus size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Pas layar"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-[6px] border border-[#364742] bg-[#131918] px-2 text-white hover:bg-[#24322E]"
          >
            <ArrowsOutSimple size={14} aria-hidden="true" />
            Pas
          </button>
        </div>
      </div>
    </div>
  );
});
