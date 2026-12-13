"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowClockwise,
  Crosshair,
  Eye,
  FileCsv,
  FilePdf,
  MagnifyingGlass,
  Trash,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import {
  deleteMeasurement,
  fetchMeasurements,
  getMeasurementPdfUrl,
  getMeasurementsCsvUrl,
  resolveApiUrl,
} from "@/lib/api";
import { fmtVal, formatDateTime, formatShortDate } from "@/lib/morphoMath";
import type {
  MeasurementListResponse,
  MeasurementRecord,
  SuitabilityStatus,
  ViewMode,
} from "@/lib/types";

const STATUS_BADGE: Record<SuitabilityStatus, { label: string; cls: string }> = {
  suitable: {
    label: "Layak",
    cls: "bg-[var(--status-suitable-bg)] text-[var(--status-suitable-fg)] border-[var(--status-suitable-fg)]/25",
  },
  warning: {
    label: "Peringatan",
    cls: "bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)] border-[var(--status-warning-fg)]/30",
  },
  not_recommended: {
    label: "Tidak Disarankan",
    cls: "bg-[var(--status-danger-bg)] text-[var(--status-danger-fg)] border-[var(--status-danger-fg)]/30",
  },
  unavailable: {
    label: "Nonaktif",
    cls: "bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-subtle)]",
  },
};

const CALIB_SHORT: Record<string, string> = {
  none: "Piksel",
  manual_2click: "2-Klik (cm)",
  aruco: "ArUco (cm)",
};

export default function HistoryPage() {
  const [data, setData] = useState<MeasurementListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode | "">("");
  const [suitability, setSuitability] = useState<SuitabilityStatus | "">("");
  const [page, setPage] = useState(1);

  const [detailItem, setDetailItem] = useState<MeasurementRecord | null>(null);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<MeasurementRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchMeasurements({
        page,
        pageSize: 15,
        q: query,
        viewMode,
        suitabilityStatus: suitability,
      });
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat riwayat pengukuran. Pastikan backend FastAPI berjalan."
      );
    } finally {
      setLoading(false);
    }
  }, [page, query, viewMode, suitability]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDetailItem(null);
        setConfirmDeleteItem(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleConfirmDelete = async () => {
    if (!confirmDeleteItem) return;
    setIsDeleting(true);
    try {
      await deleteMeasurement(confirmDeleteItem.id);
      setConfirmDeleteItem(null);
      if (detailItem?.id === confirmDeleteItem.id) setDetailItem(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus data pengukuran.");
    } finally {
      setIsDeleting(false);
    }
  };

  const hasFilters = Boolean(query.trim() || viewMode || suitability);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1
            className="font-bold tracking-tight text-[var(--text-primary)]"
            style={{ fontSize: "clamp(1.25rem, 1.1rem + 0.8vw, 1.625rem)" }}
          >
            Riwayat Pengukuran Morfometrik
          </h1>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
            Kelola arsip sesi pengukuran kerbau, buka grafik tren per individu, dan ekspor data tabel CSV atau PDF.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href={getMeasurementsCsvUrl({ viewMode })}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-4 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
          >
            <FileCsv size={17} aria-hidden="true" />
            Ekspor Semua ke CSV
          </a>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-[var(--brand-primary)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--brand-primary-hover)]"
          >
            <Crosshair size={17} weight="bold" aria-hidden="true" />
            Ukur Foto Baru
          </Link>
        </div>
      </div>

      {/* Real DB Summary Strip (only shown when real records exist) */}
      {data && data.summary.total_measurements > 0 ? (
        <section
          aria-label="Ringkasan data riwayat"
          className="grid grid-cols-2 gap-3 lg:grid-cols-4"
        >
          <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <p className="text-xs font-medium text-[var(--text-secondary)]">Total Sesi Tersimpan</p>
            <p className="num-tabular mt-1 text-2xl font-bold text-[var(--text-primary)]">
              {data.summary.total_measurements}
            </p>
          </div>
          <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <p className="text-xs font-medium text-[var(--text-secondary)]">Individu Kerbau Terdata</p>
            <p className="num-tabular mt-1 text-2xl font-bold text-[var(--text-primary)]">
              {data.summary.total_buffaloes}
            </p>
          </div>
          <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <p className="text-xs font-medium text-[var(--text-secondary)]">Rata-rata Rasio BL/WH</p>
            <p className="num-tabular mt-1 text-2xl font-bold text-[var(--brand-primary)]">
              {fmtVal(data.summary.avg_bl_to_wh, 3)}
            </p>
          </div>
          <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <p className="text-xs font-medium text-[var(--text-secondary)]">Rata-rata WH Terkalibrasi</p>
            <p className="num-tabular mt-1 text-2xl font-bold text-[var(--brand-secondary)]">
              {data.summary.avg_wh_cm !== null ? `${fmtVal(data.summary.avg_wh_cm, 1)} cm` : "-"}
            </p>
          </div>
        </section>
      ) : null}

      {/* Search & Filter Controls */}
      <section className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_180px_190px_auto]">
          <div>
            <label htmlFor="hist-search" className="block text-xs font-semibold text-[var(--text-secondary)]">
              Cari kode, nama kerbau, lokasi, atau catatan
            </label>
            <div className="relative mt-1">
              <MagnifyingGlass
                size={17}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--text-secondary)]"
                aria-hidden="true"
              />
              <input
                id="hist-search"
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Ketik kode seperti KRB-014..."
                className="min-h-[44px] w-full rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] pr-3 pl-9 text-sm text-[var(--text-primary)]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="hist-view" className="block text-xs font-semibold text-[var(--text-secondary)]">
              Mode Sudut
            </label>
            <select
              id="hist-view"
              value={viewMode}
              onChange={(e) => {
                setViewMode(e.target.value as ViewMode | "");
                setPage(1);
              }}
              className="mt-1 min-h-[44px] w-full rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
            >
              <option value="">Semua Mode</option>
              <option value="lateral">Tampak Samping</option>
              <option value="dorsal">Tampak Atas</option>
            </select>
          </div>

          <div>
            <label htmlFor="hist-suit" className="block text-xs font-semibold text-[var(--text-secondary)]">
              Status Screening
            </label>
            <select
              id="hist-suit"
              value={suitability}
              onChange={(e) => {
                setSuitability(e.target.value as SuitabilityStatus | "");
                setPage(1);
              }}
              className="mt-1 min-h-[44px] w-full rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
            >
              <option value="">Semua Status</option>
              <option value="suitable">Layak Ukur</option>
              <option value="warning">Peringatan</option>
              <option value="not_recommended">Tidak Disarankan</option>
            </select>
          </div>

          <div className="flex items-end">
            {hasFilters ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setViewMode("");
                  setSuitability("");
                  setPage(1);
                }}
                className="min-h-[44px] w-full rounded-[8px] border border-[var(--border-control)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              >
                Reset Filter
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {/* Loading State */}
      {loading ? (
        <div
          role="status"
          className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-secondary)]"
        >
          Memuat daftar riwayat pengukuran dari basis data...
        </div>
      ) : error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--status-danger-fg)]/35 bg-[var(--status-danger-bg)] p-5 text-sm text-[var(--status-danger-fg)]"
        >
          <div className="flex items-center gap-2">
            <WarningCircle size={20} weight="bold" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] bg-[var(--status-danger-fg)] px-4 text-xs font-semibold text-white hover:bg-[#7F1616]"
          >
            <ArrowClockwise size={15} aria-hidden="true" />
            Muat Ulang
          </button>
        </div>
      ) : data && data.items.length === 0 ? (
        <section className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            {hasFilters
              ? "Tidak ada sesi yang cocok dengan filter"
              : "Belum ada riwayat pengukuran tersimpan"}
          </h2>
          <p className="mx-auto mt-1.5 max-w-[48ch] text-sm text-[var(--text-secondary)]">
            {hasFilters
              ? "Coba ubah kata kunci pencarian atau hapus filter mode dan status screening."
              : "Analisis foto kerbau di Studio Ukur terlebih dahulu, lalu tekan Simpan ke Riwayat untuk menyimpannya secara permanen."}
          </p>
          <div className="mt-5">
            {hasFilters ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setViewMode("");
                  setSuitability("");
                  setPage(1);
                }}
                className="min-h-[44px] rounded-[8px] border border-[var(--border-control)] px-4 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              >
                Tampilkan Semua Riwayat
              </button>
            ) : (
              <Link
                href="/"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-[var(--brand-primary)] px-5 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)]"
              >
                <Crosshair size={18} weight="bold" aria-hidden="true" />
                Buka Studio Ukur
              </Link>
            )}
          </div>
        </section>
      ) : data ? (
        <>
          {/* Desktop Table (>= 900px) */}
          <div className="hidden overflow-hidden rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                  <th className="py-3 pl-4 pr-2 font-semibold">Kerbau</th>
                  <th className="py-3 px-2 font-semibold">Tanggal &amp; Mode</th>
                  <th className="py-3 px-2 font-semibold">Screening</th>
                  <th className="py-3 px-2 font-semibold">Ringkasan Ukuran</th>
                  <th className="py-3 px-2 font-semibold">Kalibrasi</th>
                  <th className="py-3 pl-2 pr-4 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {data.items.map((item) => {
                  const thumb = resolveApiUrl(item.annotated_image_url || item.image_url);
                  const badge = STATUS_BADGE[item.suitability_status] ?? STATUS_BADGE.unavailable;
                  const m = item.metrics;
                  return (
                    <tr key={item.id} className="hover:bg-[var(--bg-page)]">
                      <td className="py-3 pl-4 pr-2">
                        <div className="flex items-center gap-3">
                          <div className="h-12 w-16 shrink-0 overflow-hidden rounded-[6px] border border-[var(--border-subtle)] bg-[#131918]">
                            {thumb ? (
                              <img
                                src={thumb}
                                alt={`Foto sesi #${item.id}`}
                                width={64}
                                height={48}
                                className="h-full w-full object-cover"
                              />
                            ) : null}
                          </div>
                          <div className="min-w-0">
                            {item.buffalo ? (
                              <Link
                                href={`/buffalo/${encodeURIComponent(item.buffalo.buffalo_code)}`}
                                className="num-tabular font-bold text-[var(--brand-primary)] underline-offset-2 hover:underline"
                              >
                                {item.buffalo.buffalo_code}
                              </Link>
                            ) : (
                              <span className="font-semibold text-[var(--text-primary)]">
                                Sesi #{item.id}
                              </span>
                            )}
                            <p className="truncate text-[11px] text-[var(--text-secondary)]">
                              {item.buffalo?.name || item.buffalo?.farm_location || "Tanpa kode profil"}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-2">
                        <p className="font-medium text-[var(--text-primary)]">
                          {formatShortDate(item.captured_at)}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                          {item.view_mode === "dorsal" ? "Tampak Atas" : "Tampak Samping"}
                          {item.was_manually_adjusted ? " (Manual)" : ""}
                        </p>
                      </td>
                      <td className="py-3 px-2">
                        <span className={`inline-flex rounded-[4px] border px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="num-tabular py-3 px-2 text-[var(--text-primary)]">
                        {item.view_mode === "dorsal" ? (
                          <span>
                            CW/HW: <strong>{fmtVal(m?.cw_to_hw, 3)}</strong>
                            {m?.cw_cm ? ` (${fmtVal(m.cw_cm, 1)} / ${fmtVal(m.hw_cm, 1)} cm)` : ""}
                          </span>
                        ) : (
                          <div>
                            <span>
                              WH: <strong>{m?.wh_cm ? `${fmtVal(m.wh_cm, 1)} cm` : `${fmtVal(m?.wh_px, 0)} px`}</strong>
                              {" | "}BL/WH: <strong>{fmtVal(m?.bl_to_wh, 3)}</strong>
                            </span>
                            {m?.estimated_weight_kg ? (
                              <span className="block text-[11px] text-[var(--accent-calib)]">
                                Est. bobot: ~{fmtVal(m.estimated_weight_kg, 1)} kg (2D)
                              </span>
                            ) : null}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-2 text-[var(--text-secondary)]">
                        {CALIB_SHORT[item.calibration_method] ?? item.calibration_method}
                      </td>
                      <td className="py-3 pl-2 pr-4">
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailItem(item)}
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                          >
                            <Eye size={14} aria-hidden="true" />
                            Detail
                          </button>
                          <a
                            href={getMeasurementPdfUrl(item.id)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                          >
                            <FilePdf size={14} aria-hidden="true" />
                            PDF
                          </a>
                          <button
                            type="button"
                            aria-label={`Hapus sesi #${item.id}`}
                            onClick={() => setConfirmDeleteItem(item)}
                            className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-[6px] border border-[var(--status-danger-fg)]/40 bg-[var(--status-danger-bg)] text-[var(--status-danger-fg)] hover:bg-[var(--status-danger-fg)] hover:text-white"
                          >
                            <Trash size={15} aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile & Tablet Stacked Cards (< 900px) */}
          <div className="space-y-3 lg:hidden">
            {data.items.map((item) => {
              const thumb = resolveApiUrl(item.annotated_image_url || item.image_url);
              const badge = STATUS_BADGE[item.suitability_status] ?? STATUS_BADGE.unavailable;
              const m = item.metrics;
              return (
                <article
                  key={item.id}
                  className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
                >
                  <div className="flex items-start gap-3">
                    <div className="h-16 w-20 shrink-0 overflow-hidden rounded-[8px] border border-[var(--border-subtle)] bg-[#131918]">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={`Foto sesi #${item.id}`}
                          width={80}
                          height={64}
                          className="h-full w-full object-cover"
                        />
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {item.buffalo ? (
                          <Link
                            href={`/buffalo/${encodeURIComponent(item.buffalo.buffalo_code)}`}
                            className="num-tabular text-sm font-bold text-[var(--brand-primary)] underline-offset-2 hover:underline"
                          >
                            {item.buffalo.buffalo_code}
                          </Link>
                        ) : (
                          <span className="text-sm font-bold text-[var(--text-primary)]">
                            Sesi #{item.id}
                          </span>
                        )}
                        <span className={`rounded-[4px] border px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        {formatShortDate(item.captured_at)} |{" "}
                        {item.view_mode === "dorsal" ? "Tampak Atas" : "Tampak Samping"} |{" "}
                        {CALIB_SHORT[item.calibration_method] ?? item.calibration_method}
                      </p>
                      <p className="num-tabular mt-1.5 text-xs font-medium text-[var(--text-primary)]">
                        {item.view_mode === "dorsal"
                          ? `CW/HW ${fmtVal(m?.cw_to_hw, 3)}`
                          : `WH ${m?.wh_cm ? `${fmtVal(m.wh_cm, 1)} cm` : `${fmtVal(m?.wh_px, 0)} px`} | BL/WH ${fmtVal(m?.bl_to_wh, 3)}`}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setDetailItem(item)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-[8px] border border-[var(--border-control)] text-xs font-semibold text-[var(--text-primary)]"
                    >
                      <Eye size={15} aria-hidden="true" />
                      Detail
                    </button>
                    <a
                      href={getMeasurementPdfUrl(item.id)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-[8px] border border-[var(--border-control)] text-xs font-semibold text-[var(--text-primary)]"
                    >
                      <FilePdf size={15} aria-hidden="true" />
                      PDF
                    </a>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteItem(item)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-[8px] border border-[var(--status-danger-fg)]/40 bg-[var(--status-danger-bg)] text-xs font-semibold text-[var(--status-danger-fg)]"
                    >
                      <Trash size={15} aria-hidden="true" />
                      Hapus
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Pagination */}
          {data.pagination.total_pages > 1 ? (
            <div className="flex items-center justify-between gap-2 pt-1 text-xs">
              <span className="text-[var(--text-secondary)]">
                Halaman {data.pagination.page} dari {data.pagination.total_pages} ({data.pagination.total_items} data)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="min-h-[40px] rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 font-semibold disabled:opacity-50"
                >
                  Sebelumnya
                </button>
                <button
                  type="button"
                  disabled={page >= data.pagination.total_pages}
                  onClick={() => setPage((p) => p + 1)}
                  className="min-h-[40px] rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 font-semibold disabled:opacity-50"
                >
                  Berikutnya
                </button>
              </div>
            </div>
          ) : null}
        </>
      ) : null}

      {/* Detail Modal */}
      {detailItem ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111C19]/55 p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="detail-title"
        >
          <div
            className="max-h-[92dvh] w-full max-w-[720px] overflow-y-auto rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
            style={{ boxShadow: "var(--shadow-popover)" }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="detail-title" className="text-lg font-bold text-[var(--text-primary)]">
                  Detail Pengukuran #{detailItem.id}
                  {detailItem.buffalo ? ` (${detailItem.buffalo.buffalo_code})` : ""}
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  {formatDateTime(detailItem.captured_at)} |{" "}
                  {detailItem.view_mode === "dorsal" ? "Tampak Atas" : "Tampak Samping"} |{" "}
                  {detailItem.was_manually_adjusted ? "Disesuaikan Manual" : "Otomatis AI"}
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup detail"
                onClick={() => setDetailItem(null)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[8px] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>

            {(detailItem.image_url || detailItem.annotated_image_url) ? (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {detailItem.image_url ? (
                  <figure className="overflow-hidden rounded-[8px] border border-[var(--border-subtle)] bg-[#131918]">
                    <img
                      src={resolveApiUrl(detailItem.image_url) ?? ""}
                      alt="Citra asli"
                      className="max-h-[240px] w-full object-contain"
                    />
                    <figcaption className="px-2.5 py-1.5 text-xs text-[var(--text-on-stage-muted)]">
                      Citra Asli
                    </figcaption>
                  </figure>
                ) : null}
                {detailItem.annotated_image_url ? (
                  <figure className="overflow-hidden rounded-[8px] border border-[var(--border-subtle)] bg-[#131918]">
                    <img
                      src={resolveApiUrl(detailItem.annotated_image_url) ?? ""}
                      alt="Citra beranotasi"
                      className="max-h-[240px] w-full object-contain"
                    />
                    <figcaption className="px-2.5 py-1.5 text-xs text-[var(--text-on-stage-muted)]">
                      Overlay Anatomis
                    </figcaption>
                  </figure>
                ) : null}
              </div>
            ) : null}

            {detailItem.metrics ? (
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(detailItem.view_mode === "dorsal"
                  ? [
                      ["CW", detailItem.metrics.cw_cm ? `${fmtVal(detailItem.metrics.cw_cm, 1)} cm` : `${fmtVal(detailItem.metrics.cw_px, 1)} px`],
                      ["HW", detailItem.metrics.hw_cm ? `${fmtVal(detailItem.metrics.hw_cm, 1)} cm` : `${fmtVal(detailItem.metrics.hw_px, 1)} px`],
                      ["CW/HW", fmtVal(detailItem.metrics.cw_to_hw, 4)],
                    ]
                  : [
                      ["WH", detailItem.metrics.wh_cm ? `${fmtVal(detailItem.metrics.wh_cm, 1)} cm` : `${fmtVal(detailItem.metrics.wh_px, 1)} px`],
                      ["HH", detailItem.metrics.hh_cm ? `${fmtVal(detailItem.metrics.hh_cm, 1)} cm` : `${fmtVal(detailItem.metrics.hh_px, 1)} px`],
                      ["BL", detailItem.metrics.bl_cm ? `${fmtVal(detailItem.metrics.bl_cm, 1)} cm` : `${fmtVal(detailItem.metrics.bl_px, 1)} px`],
                      ["CD", detailItem.metrics.cd_cm ? `${fmtVal(detailItem.metrics.cd_cm, 1)} cm` : `${fmtVal(detailItem.metrics.cd_px, 1)} px`],
                      ["CC*", detailItem.metrics.cc_proxy_cm ? `${fmtVal(detailItem.metrics.cc_proxy_cm, 1)} cm` : `${fmtVal(detailItem.metrics.cc_proxy_px, 1)} px`],
                      ["CBW", detailItem.metrics.cbw_cm ? `${fmtVal(detailItem.metrics.cbw_cm, 1)} cm` : `${fmtVal(detailItem.metrics.cbw_px, 1)} px`],
                      ["BL/WH", fmtVal(detailItem.metrics.bl_to_wh, 4)],
                      ["Est. Bobot (2D)", detailItem.metrics.estimated_weight_kg ? `~${fmtVal(detailItem.metrics.estimated_weight_kg, 1)} kg` : "-"],
                    ]
                ).map(([k, v]) => (
                  <div key={k} className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2.5">
                    <p className="text-[11px] font-medium text-[var(--text-secondary)]">{k}</p>
                    <p className="num-tabular mt-0.5 text-sm font-bold text-[var(--text-primary)]">{v}</p>
                  </div>
                ))}
              </div>
            ) : null}

            {detailItem.notes ? (
              <p className="mt-3 rounded-[8px] bg-[var(--bg-subtle)] p-3 text-xs text-[var(--text-primary)]">
                <strong>Catatan:</strong> {detailItem.notes}
              </p>
            ) : null}

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              {detailItem.buffalo ? (
                <Link
                  href={`/buffalo/${encodeURIComponent(detailItem.buffalo.buffalo_code)}`}
                  className="inline-flex min-h-[44px] items-center rounded-[8px] border border-[var(--border-control)] px-4 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  Lihat Grafik Profil {detailItem.buffalo.buffalo_code}
                </Link>
              ) : null}
              <a
                href={getMeasurementPdfUrl(detailItem.id)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] bg-[var(--brand-primary)] px-4 text-xs font-semibold text-white hover:bg-[var(--brand-primary-hover)]"
              >
                <FilePdf size={16} aria-hidden="true" />
                Unduh Laporan PDF
              </a>
            </div>
          </div>
        </div>
      ) : null}

      {/* Delete Confirmation Modal */}
      {confirmDeleteItem ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111C19]/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="del-title"
        >
          <div
            className="w-full max-w-[420px] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
            style={{ boxShadow: "var(--shadow-popover)" }}
          >
            <h2 id="del-title" className="text-base font-bold text-[var(--text-primary)]">
              Hapus Sesi Pengukuran #{confirmDeleteItem.id}?
            </h2>
            <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
              Data ukuran beserta berkas gambar terkait akan dihapus permanen dari penyimpanan lokal.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteItem(null)}
                className="min-h-[44px] rounded-[8px] border border-[var(--border-control)] px-4 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void handleConfirmDelete()}
                className="min-h-[44px] rounded-[8px] bg-[var(--status-danger-fg)] px-4 text-xs font-semibold text-white hover:bg-[#7F1616] disabled:opacity-60"
              >
                {isDeleting ? "Menghapus..." : "Hapus Permanen"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
