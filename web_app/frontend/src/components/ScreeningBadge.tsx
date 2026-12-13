"use client";

import {
  Camera,
  CheckCircle,
  Info,
  Warning,
  XCircle,
} from "@phosphor-icons/react";
import type { ScreeningResult } from "@/lib/types";

interface ScreeningBadgeProps {
  screening: ScreeningResult;
  acknowledgedWarning: boolean;
  onAcknowledgeWarning: () => void;
  onRetakePhoto: () => void;
}

const CATEGORY_LABELS: Record<string, string> = {
  clear_small_group: "Kelompok kecil jelas",
  herd_wide: "Kawanan luas / jarak jauh",
  occluded_fence: "Terhalang pagar / oklusi",
  closeup_partial: "Close-up / tubuh terpotong",
  unavailable: "Model screening nonaktif",
};

export function ScreeningBadge({
  screening,
  acknowledgedWarning,
  onAcknowledgeWarning,
  onRetakePhoto,
}: ScreeningBadgeProps) {
  const confPct = (screening.confidence * 100).toFixed(1).replace(".", ",");
  const catLabel = CATEGORY_LABELS[screening.predicted_category] ?? screening.predicted_category;

  if (screening.suitability_status === "suitable") {
    return (
      <section
        aria-label="Status kelayakan foto"
        className="rounded-[8px] border border-[var(--status-suitable-fg)]/25 bg-[var(--status-suitable-bg)] p-3.5"
      >
        <div className="flex items-start gap-2.5">
          <CheckCircle
            size={20}
            weight="bold"
            className="mt-0.5 shrink-0 text-[var(--status-suitable-fg)]"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[var(--status-suitable-fg)]">
                Layak Ukur ({catLabel})
              </span>
              <span className="num-tabular rounded-[4px] bg-[var(--bg-surface)] px-2 py-0.5 text-xs font-medium text-[var(--status-suitable-fg)]">
                {confPct}%
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-primary)]">
              {screening.message}
            </p>
          </div>
        </div>
      </section>
    );
  }

  if (screening.suitability_status === "warning") {
    return (
      <section
        aria-label="Peringatan kelayakan foto"
        className="rounded-[8px] border border-[var(--status-warning-fg)]/35 bg-[var(--status-warning-bg)] p-3.5"
      >
        <div className="flex items-start gap-2.5">
          <Warning
            size={20}
            weight="bold"
            className="mt-0.5 shrink-0 text-[var(--status-warning-fg)]"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[var(--status-warning-fg)]">
                Peringatan ({catLabel})
              </span>
              <span className="num-tabular rounded-[4px] bg-[var(--bg-surface)] px-2 py-0.5 text-xs font-medium text-[var(--status-warning-fg)]">
                {confPct}%
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-primary)]">
              {screening.message} {screening.recommendation}
            </p>
          </div>
        </div>
      </section>
    );
  }

  if (screening.suitability_status === "not_recommended") {
    return (
      <section
        aria-label="Foto tidak disarankan untuk pengukuran"
        className="rounded-[8px] border border-[var(--status-danger-fg)]/35 bg-[var(--status-danger-bg)] p-3.5"
      >
        <div className="flex items-start gap-2.5">
          <XCircle
            size={20}
            weight="bold"
            className="mt-0.5 shrink-0 text-[var(--status-danger-fg)]"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[var(--status-danger-fg)]">
                Tidak Disarankan ({catLabel})
              </span>
              <span className="num-tabular rounded-[4px] bg-[var(--bg-surface)] px-2 py-0.5 text-xs font-medium text-[var(--status-danger-fg)]">
                {confPct}%
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-primary)]">
              {screening.message} {screening.recommendation}
            </p>
            {!acknowledgedWarning ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onRetakePhoto}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] bg-[var(--status-danger-fg)] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#7F1616]"
                >
                  <Camera size={16} weight="bold" aria-hidden="true" />
                  Ambil Foto Ulang
                </button>
                <button
                  type="button"
                  onClick={onAcknowledgeWarning}
                  className="inline-flex min-h-[44px] items-center rounded-[8px] border border-[var(--status-danger-fg)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--status-danger-fg)] transition-colors hover:bg-[var(--bg-subtle)]"
                >
                  Tetap Lanjutkan Analisis
                </button>
              </div>
            ) : (
              <p className="mt-2 text-xs font-medium text-[var(--status-danger-fg)]">
                Analisis tetap dilanjutkan oleh pengguna. Periksa titik landmark pada kanvas.
              </p>
            )}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Status screening tidak tersedia"
      className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5"
    >
      <div className="flex items-start gap-2.5">
        <Info
          size={20}
          weight="bold"
          className="mt-0.5 shrink-0 text-[var(--text-secondary)]"
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[var(--text-primary)]">{catLabel}</p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
            {screening.message}
          </p>
        </div>
      </div>
    </section>
  );
}
