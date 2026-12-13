"use client";

import { useState } from "react";
import {
  ArrowsHorizontal,
  DownloadSimple,
  FileCsv,
  FilePdf,
  FloppyDisk,
  Ruler,
  Scales,
  Warning,
} from "@phosphor-icons/react";
import { fmtVal } from "@/lib/morphoMath";
import type {
  AnatomicalMetricsPx,
  AnatomicalRatios,
  CalibrationMethod,
  CalibrationResult,
  FacingDir,
  GeometricFeatures,
  InstanceResult,
  ViewMode,
} from "@/lib/types";

interface MetricsPanelProps {
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  instances: InstanceResult[];
  activeInstanceId: number;
  onSelectInstance: (id: number) => void;
  activeFacingDir: FacingDir;
  canFlipFacing: boolean;
  onFlipFacing: () => void;
  calibrationMethod: CalibrationMethod;
  onCalibrationMethodChange: (m: CalibrationMethod) => void;
  arucoCalibration: CalibrationResult | null;
  calibPxSpan: number | null;
  referenceCm: number;
  onReferenceCmChange: (cm: number) => void;
  scaleCmPerPx: number | null;
  isCalibratingCanvas: boolean;
  onStartTwoClickRuler: () => void;
  metricsPx: AnatomicalMetricsPx;
  ratios: AnatomicalRatios;
  geometric: GeometricFeatures;
  weightKg: number | null;
  wasManuallyAdjusted: boolean;
  savedMeasurementId: number | null;
  onOpenSaveModal: () => void;
  onDownloadPdf: () => void;
  onExportCsv: () => void;
}

const GEOM_LABELS: Array<{ key: keyof GeometricFeatures; label: string; decimals: number }> = [
  { key: "bbox_aspect_ratio", label: "Rasio Aspek BBox", decimals: 4 },
  { key: "elongation_ratio", label: "Elongation Ratio", decimals: 4 },
  { key: "ellipse_axis_ratio", label: "Rasio Sumbu Elips", decimals: 4 },
  { key: "eccentricity", label: "Eccentricity", decimals: 4 },
  { key: "compactness", label: "Compactness", decimals: 4 },
  { key: "solidity", label: "Solidity (Keutuhan)", decimals: 4 },
  { key: "oriented_extent", label: "Oriented Extent", decimals: 4 },
  { key: "norm_perimeter", label: "Perimeter Ternormalisasi", decimals: 4 },
  { key: "front_depth_ratio", label: "Rasio Kedalaman Depan", decimals: 4 },
  { key: "mid_depth_ratio", label: "Rasio Kedalaman Tengah", decimals: 4 },
  { key: "rear_depth_ratio", label: "Rasio Kedalaman Belakang", decimals: 4 },
  { key: "chest_to_hip_ratio", label: "Rasio Dada ke Pinggul", decimals: 4 },
  { key: "dorsal_curvature_idx", label: "Indeks Kelengkungan Punggung", decimals: 5 },
  { key: "hu_m1", label: "Hu Moment M1", decimals: 4 },
  { key: "hu_m2", label: "Hu Moment M2", decimals: 4 },
];

export function MetricsPanel({
  viewMode,
  onViewModeChange,
  instances,
  activeInstanceId,
  onSelectInstance,
  activeFacingDir,
  canFlipFacing,
  onFlipFacing,
  calibrationMethod,
  onCalibrationMethodChange,
  arucoCalibration,
  calibPxSpan,
  referenceCm,
  onReferenceCmChange,
  scaleCmPerPx,
  isCalibratingCanvas,
  onStartTwoClickRuler,
  metricsPx,
  ratios,
  geometric,
  weightKg,
  wasManuallyAdjusted,
  savedMeasurementId,
  onOpenSaveModal,
  onDownloadPdf,
  onExportCsv,
}: MetricsPanelProps) {
  const [activeTab, setActiveTab] = useState<"anatomical" | "geometric">("anatomical");
  const activeInstance = instances.find((i) => i.instance_id === activeInstanceId) ?? instances[0];

  const cmVal = (px: number | null) =>
    scaleCmPerPx && px !== null ? fmtVal(px * scaleCmPerPx, 1) : "-";

  const lateralRows: Array<{
    code: string;
    name: string;
    swatch: string;
    px: number;
    ratio: string;
    indicative?: boolean;
  }> = [
    { code: "WH", name: "Tinggi Pundak", swatch: "#FFE135", px: metricsPx.WH, ratio: "1,0000" },
    { code: "HH", name: "Tinggi Pinggul", swatch: "#4ADE80", px: metricsPx.HH, ratio: fmtVal(ratios.HH_to_WH, 4) },
    { code: "BL", name: "Panjang Badan", swatch: "#FFFFFF", px: metricsPx.BL, ratio: fmtVal(ratios.BL_to_WH, 4) },
    { code: "CD", name: "Kedalaman Dada", swatch: "#FF9F1C", px: metricsPx.CD, ratio: fmtVal(ratios.CD_to_WH, 4) },
    {
      code: "CC*",
      name: "Estimasi Lingkar Dada",
      swatch: "#FF9F1C",
      px: metricsPx.CC_proxy,
      ratio: fmtVal(ratios.CC_proxy_to_WH, 4),
      indicative: true,
    },
    { code: "CBW", name: "Lebar Tulang Kering", swatch: "#F472B6", px: metricsPx.CBW, ratio: fmtVal(ratios.CBW_to_WH, 4) },
    {
      code: "CBC*",
      name: "Est. Lingkar Tulang Kering",
      swatch: "#F472B6",
      px: metricsPx.CBC_proxy,
      ratio: fmtVal(ratios.CBC_proxy_to_WH, 4),
      indicative: true,
    },
  ];

  const dorsalRows: Array<{
    code: string;
    name: string;
    swatch: string;
    px: number | null;
    ratio: string;
  }> = [
    {
      code: "CW",
      name: "Lebar Dada (Dorsal)",
      swatch: "#FFE135",
      px: metricsPx.CW,
      ratio: ratios.CW_to_HW !== null ? `CW/HW ${fmtVal(ratios.CW_to_HW, 4)}` : "-",
    },
    {
      code: "HW",
      name: "Lebar Pinggul (Dorsal)",
      swatch: "#4ADE80",
      px: metricsPx.HW,
      ratio: "Basis rasio",
    },
  ];

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {/* Mode & Individual Selector */}
      <section className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
            Sudut Pandang &amp; Individu
          </h2>
          <div className="inline-flex rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-subtle)] p-0.5">
            <button
              type="button"
              aria-pressed={viewMode === "lateral"}
              onClick={() => onViewModeChange("lateral")}
              className={`min-h-[38px] rounded-[6px] px-3 text-xs font-semibold transition-colors ${
                viewMode === "lateral"
                  ? "bg-[var(--brand-primary)] text-white"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Tampak Samping
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "dorsal"}
              onClick={() => onViewModeChange("dorsal")}
              className={`min-h-[38px] rounded-[6px] px-3 text-xs font-semibold transition-colors ${
                viewMode === "dorsal"
                  ? "bg-[var(--brand-secondary)] text-white"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Tampak Atas
            </button>
          </div>
        </div>

        {/* Detected buffalo selector chips */}
        <div className="mt-3">
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            Individu terdeteksi ({instances.length} ekor):
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {instances.map((inst) => {
              const selected = inst.instance_id === activeInstanceId;
              return (
                <button
                  key={inst.instance_id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelectInstance(inst.instance_id)}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border px-3 text-xs font-semibold transition-colors ${
                    selected
                      ? "border-[var(--brand-primary)] bg-[var(--brand-primary-tint)] text-[var(--brand-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:border-[var(--border-control)]"
                  }`}
                >
                  <span className="num-tabular">#{inst.instance_id}</span>
                  <span className="num-tabular text-[11px] font-normal text-[var(--text-secondary)]">
                    {(inst.det_confidence * 100).toFixed(0)}%
                  </span>
                  {inst.is_truncated ? (
                    <Warning
                      size={14}
                      weight="bold"
                      className="text-[var(--status-warning-fg)]"
                      aria-label="Sebagian tubuh terpotong tepi gambar"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        {activeInstance?.is_truncated ? (
          <p className="mt-2.5 flex items-center gap-1.5 rounded-[6px] bg-[var(--status-warning-bg)] px-2.5 py-1.5 text-xs text-[var(--status-warning-fg)]">
            <Warning size={15} weight="bold" className="shrink-0" aria-hidden="true" />
            Individu #{activeInstance.instance_id} menyentuh tepi foto (terpotong sebagian).
          </p>
        ) : null}

        {viewMode === "lateral" ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
            <span className="text-xs text-[var(--text-secondary)]">
              Arah hadap aktif:{" "}
              <strong className="font-semibold text-[var(--text-primary)]">
                {activeFacingDir === "right" ? "Menghadap Kanan" : "Menghadap Kiri"}
              </strong>
            </span>
            <button
              type="button"
              disabled={!canFlipFacing}
              onClick={onFlipFacing}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)] disabled:opacity-50"
            >
              <ArrowsHorizontal size={15} aria-hidden="true" />
              Balik Arah Hadap
            </button>
          </div>
        ) : null}
      </section>

      {/* Scale Calibration Panel (FR-06) */}
      <section className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
            Kalibrasi Skala (px ke cm)
          </h2>
          {scaleCmPerPx ? (
            <span className="num-tabular rounded-[4px] bg-[var(--brand-primary-tint)] px-2 py-0.5 text-xs font-semibold text-[var(--brand-primary)]">
              {scaleCmPerPx.toFixed(4)} cm/px
            </span>
          ) : null}
        </div>

        <div className="mt-3 grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Metode kalibrasi skala">
          {(
            [
              { id: "none", label: "Piksel" },
              { id: "manual_2click", label: "2-Klik" },
              { id: "aruco", label: "ArUco" },
            ] as const
          ).map((opt) => {
            const active = calibrationMethod === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onCalibrationMethodChange(opt.id)}
                className={`min-h-[44px] rounded-[8px] border px-2 text-xs font-semibold ${
                  active
                    ? "border-[var(--brand-primary)] bg-[var(--brand-primary-tint)] text-[var(--brand-primary)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:border-[var(--border-control)]"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {calibrationMethod === "none" ? (
          <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
            Mode bawaan menampilkan ukuran piksel dan seluruh rasio bebas skala kamera (BL/WH, HH/WH, CD/WH, CW/HW). Pilih 2-Klik atau ArUco untuk konversi ke sentimeter.
          </p>
        ) : null}

        {calibrationMethod === "manual_2click" ? (
          <div className="mt-3 space-y-3">
            <button
              type="button"
              onClick={onStartTwoClickRuler}
              className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[8px] px-3.5 text-xs font-semibold transition-colors ${
                isCalibratingCanvas
                  ? "bg-[var(--accent-calib)] text-white hover:bg-[var(--accent-calib-hover)]"
                  : "border border-[var(--accent-calib)] bg-[var(--accent-calib-tint)] text-[var(--accent-calib)] hover:bg-[#FDE68A]"
              }`}
            >
              <Ruler size={17} weight="bold" aria-hidden="true" />
              {isCalibratingCanvas
                ? "Sedang Memilih Titik A & B di Kanvas..."
                : calibPxSpan
                ? "Ulangi Garis Penggaris 2-Klik"
                : "Aktifkan Penggaris Kalibrasi 2-Klik"}
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="calib-ref-cm"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Panjang acuan (cm)
                </label>
                <input
                  id="calib-ref-cm"
                  type="number"
                  min={1}
                  max={500}
                  step={0.5}
                  value={referenceCm}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (!Number.isNaN(v) && v > 0) onReferenceCmChange(v);
                  }}
                  className="num-tabular mt-1 min-h-[44px] w-full rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div className="flex flex-col justify-end">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Panjang garis acuan
                </span>
                <div className="num-tabular mt-1 flex min-h-[44px] items-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 text-sm text-[var(--text-primary)]">
                  {calibPxSpan ? `${fmtVal(calibPxSpan, 1)} px` : "Belum ditarik"}
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {calibrationMethod === "aruco" ? (
          <div className="mt-3 text-xs leading-relaxed">
            {arucoCalibration?.detected && arucoCalibration.scale_cm_per_px ? (
              <div className="rounded-[8px] border border-[var(--status-suitable-fg)]/25 bg-[var(--status-suitable-bg)] p-3 text-[var(--text-primary)]">
                <p className="font-semibold text-[var(--status-suitable-fg)]">
                  ArUco Marker ID #{arucoCalibration.marker_id ?? 0} terdeteksi otomatis
                </p>
                <p className="mt-1 text-[var(--text-secondary)]">
                  Sisi marker: <span className="num-tabular font-medium text-[var(--text-primary)]">{arucoCalibration.reference_cm} cm</span> ({arucoCalibration.marker_px_size} px)
                </p>
              </div>
            ) : (
              <div className="rounded-[8px] border border-[var(--status-warning-fg)]/30 bg-[var(--status-warning-bg)] p-3 text-[var(--text-primary)]">
                Marker ArUco belum terdeteksi pada foto ini. Aktifkan opsi Deteksi ArUco sebelum menganalisis foto yang memuat papan ArUco, atau gunakan metode 2-Klik.
              </div>
            )}
          </div>
        ) : null}
      </section>

      {/* Anatomical & 15 Geometric Parameters Table */}
      <section className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div role="tablist" aria-label="Kategori fitur morfometrik" className="inline-flex gap-1">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "anatomical"}
              onClick={() => setActiveTab("anatomical")}
              className={`min-h-[40px] rounded-[8px] px-3 text-xs font-semibold transition-colors ${
                activeTab === "anatomical"
                  ? "bg-[var(--brand-primary)] text-white"
                  : "bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Parameter Anatomis
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "geometric"}
              onClick={() => setActiveTab("geometric")}
              className={`min-h-[40px] rounded-[8px] px-3 text-xs font-semibold transition-colors ${
                activeTab === "geometric"
                  ? "bg-[var(--brand-primary)] text-white"
                  : "bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              15 Fitur Geometris
            </button>
          </div>

          {wasManuallyAdjusted ? (
            <span className="rounded-[4px] border border-[var(--accent-calib)]/40 bg-[var(--accent-calib-tint)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-calib)]">
              Disesuaikan Manual
            </span>
          ) : null}
        </div>

        {activeTab === "anatomical" ? (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                  <th className="py-2 pr-2 font-semibold">Parameter</th>
                  <th className="py-2 px-2 text-right font-semibold">px</th>
                  <th className="py-2 px-2 text-right font-semibold">cm</th>
                  <th className="py-2 pl-2 text-right font-semibold">
                    {viewMode === "dorsal" ? "Rasio" : "Rasio / WH"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]/70">
                {(viewMode === "dorsal" ? dorsalRows : lateralRows).map((r) => (
                  <tr key={r.code} className="hover:bg-[var(--bg-page)]">
                    <td className="py-2.5 pr-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="inline-block h-2.5 w-2.5 shrink-0 rounded-[2px] border border-[#0A0F0E]"
                          style={{ backgroundColor: r.swatch }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <span className="num-tabular font-semibold text-[var(--text-primary)]">
                            {r.code}
                          </span>
                          <span className="block truncate text-[11px] text-[var(--text-secondary)]">
                            {r.name}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="num-tabular py-2.5 px-2 text-right text-[var(--text-primary)]">
                      {fmtVal(r.px, 1)}
                    </td>
                    <td className="num-tabular py-2.5 px-2 text-right font-semibold text-[var(--brand-primary)]">
                      {cmVal(r.px)}
                    </td>
                    <td className="num-tabular py-2.5 pl-2 text-right text-[var(--text-secondary)]">
                      {r.ratio}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {viewMode === "lateral" ? (
              <p className="mt-2.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                *CC_proxy (elips Ramanujan, b/a = 0,60) dan CBC_proxy (pi x CBW) merupakan Estimasi Geometri 2D / Indikatif.
              </p>
            ) : null}
          </div>
        ) : (
          <div className="mt-3 max-h-[300px] overflow-y-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                  <th className="py-2 pr-2 font-semibold">Deskriptor Siluet</th>
                  <th className="py-2 pl-2 text-right font-semibold">Nilai</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]/70">
                {GEOM_LABELS.map((item) => (
                  <tr key={item.key}>
                    <td className="py-2 pr-2 text-[var(--text-primary)]">{item.label}</td>
                    <td className="num-tabular py-2 pl-2 text-right font-medium text-[var(--text-primary)]">
                      {fmtVal(geometric[item.key], item.decimals)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Indicative Body Weight (FR-07: Lateral + Calibrated cm only) */}
      {viewMode === "lateral" && weightKg !== null ? (
        <section
          aria-label="Estimasi bobot badan indikatif"
          className="rounded-[12px] border border-[var(--accent-calib)]/45 bg-[var(--accent-calib-tint)] p-4"
        >
          <div className="flex items-start gap-2.5">
            <Scales
              size={22}
              weight="bold"
              className="mt-0.5 shrink-0 text-[var(--accent-calib)]"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-[var(--accent-calib)]">
                  Estimasi Bobot Badan Indikatif
                </h3>
                <span className="num-tabular text-lg font-bold text-[var(--text-primary)]">
                  ~{fmtVal(weightKg, 1)} kg
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-primary)]">
                Estimasi Geometri 2D / Indikatif memakai modifikasi rumus Schaeffer (CC_proxy^2 x BL / 10815). Bukan pengganti timbangan digital.
              </p>
            </div>
          </div>
        </section>
      ) : null}

      {/* Primary & Export Actions */}
      <section className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onOpenSaveModal}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[8px] bg-[var(--brand-primary)] px-4 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-primary-hover)]"
          >
            <FloppyDisk size={18} weight="bold" aria-hidden="true" />
            {savedMeasurementId ? `Simpan Sesi Baru (Tersimpan #${savedMeasurementId})` : "Simpan ke Riwayat"}
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onDownloadPdf}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
            >
              <FilePdf size={17} aria-hidden="true" />
              Unduh PDF
            </button>
            <button
              type="button"
              onClick={onExportCsv}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
            >
              <FileCsv size={17} aria-hidden="true" />
              Ekspor CSV
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
