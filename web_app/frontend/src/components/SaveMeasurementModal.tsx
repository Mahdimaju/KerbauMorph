"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle, FilePdf, X } from "@phosphor-icons/react";
import { getMeasurementPdfUrl } from "@/lib/api";
import type { AgeGroup, MeasurementRecord, SexType } from "@/lib/types";

export interface SaveFormValues {
  buffalo_code: string;
  buffalo_name: string;
  age_group: AgeGroup;
  sex: SexType;
  farm_location: string;
  captured_at: string;
  notes: string;
}

interface SaveMeasurementModalProps {
  open: boolean;
  initialBuffaloCode?: string;
  isSubmitting: boolean;
  errorMessage: string | null;
  savedRecord: MeasurementRecord | null;
  onClose: () => void;
  onSubmit: (values: SaveFormValues) => void;
}

export function SaveMeasurementModal({
  open,
  initialBuffaloCode = "",
  isSubmitting,
  errorMessage,
  savedRecord,
  onClose,
  onSubmit,
}: SaveMeasurementModalProps) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState<SaveFormValues>({
    buffalo_code: initialBuffaloCode,
    buffalo_name: "",
    age_group: "adult",
    sex: "unknown",
    farm_location: "",
    captured_at: todayStr,
    notes: "",
  });

  useEffect(() => {
    if (initialBuffaloCode) {
      setForm((prev) => ({ ...prev, buffalo_code: initialBuffaloCode }));
    }
  }, [initialBuffaloCode]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111C19]/55 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-modal-title"
    >
      <div
        className="max-h-[92dvh] w-full max-w-[520px] overflow-y-auto rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
        style={{ boxShadow: "var(--shadow-popover)" }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="save-modal-title" className="text-lg font-bold text-[var(--text-primary)]">
              Simpan Hasil Pengukuran
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Isi kode kerbau untuk melacak grafik pertumbuhan individu dari waktu ke waktu.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog simpan"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[8px] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        {savedRecord ? (
          <div className="mt-4 space-y-4">
            <div className="rounded-[8px] border border-[var(--status-suitable-fg)]/30 bg-[var(--status-suitable-bg)] p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--status-suitable-fg)]">
                <CheckCircle size={20} weight="bold" aria-hidden="true" />
                Pengukuran #{savedRecord.id} berhasil disimpan
              </div>
              <p className="mt-1 text-xs text-[var(--text-primary)]">
                {savedRecord.buffalo
                  ? `Tercatat pada profil kerbau ${savedRecord.buffalo.buffalo_code}.`
                  : "Tersimpan ke daftar riwayat pengukuran."}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <a
                href={getMeasurementPdfUrl(savedRecord.id)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-[8px] bg-[var(--brand-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)]"
              >
                <FilePdf size={18} weight="bold" aria-hidden="true" />
                Unduh Laporan PDF
              </a>
              {savedRecord.buffalo ? (
                <Link
                  href={`/buffalo/${encodeURIComponent(savedRecord.buffalo.buffalo_code)}`}
                  onClick={onClose}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[8px] border border-[var(--border-control)] px-4 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  Lihat Profil {savedRecord.buffalo.buffalo_code}
                </Link>
              ) : (
                <Link
                  href="/history"
                  onClick={onClose}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[8px] border border-[var(--border-control)] px-4 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  Buka Riwayat
                </Link>
              )}
            </div>
          </div>
        ) : (
          <form
            className="mt-4 space-y-3.5"
            onSubmit={(e) => {
              e.preventDefault();
              onSubmit(form);
            }}
          >
            {errorMessage ? (
              <div
                role="alert"
                className="rounded-[8px] border border-[var(--status-danger-fg)]/35 bg-[var(--status-danger-bg)] p-3 text-xs font-medium text-[var(--status-danger-fg)]"
              >
                {errorMessage}
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="m-code" className="block text-xs font-semibold text-[var(--text-primary)]">
                  Kode Kerbau (opsional)
                </label>
                <input
                  id="m-code"
                  type="text"
                  placeholder="Contoh: KRB-014"
                  value={form.buffalo_code}
                  onChange={(e) => setForm({ ...form, buffalo_code: e.target.value })}
                  className="num-tabular mt-1 min-h-[44px] w-full rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label htmlFor="m-name" className="block text-xs font-semibold text-[var(--text-primary)]">
                  Nama Kerbau (opsional)
                </label>
                <input
                  id="m-name"
                  type="text"
                  placeholder="Nama panggilan ternak"
                  value={form.buffalo_name}
                  onChange={(e) => setForm({ ...form, buffalo_name: e.target.value })}
                  className="mt-1 min-h-[44px] w-full rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="m-age" className="block text-xs font-semibold text-[var(--text-primary)]">
                  Kategori Usia
                </label>
                <select
                  id="m-age"
                  value={form.age_group}
                  onChange={(e) => setForm({ ...form, age_group: e.target.value as AgeGroup })}
                  className="mt-1 min-h-[44px] w-full rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 text-sm text-[var(--text-primary)]"
                >
                  <option value="adult">Dewasa</option>
                  <option value="juvenile">Muda</option>
                  <option value="calf">Pedet</option>
                  <option value="unknown">Tidak diketahui</option>
                </select>
              </div>

              <div>
                <label htmlFor="m-sex" className="block text-xs font-semibold text-[var(--text-primary)]">
                  Jenis Kelamin
                </label>
                <select
                  id="m-sex"
                  value={form.sex}
                  onChange={(e) => setForm({ ...form, sex: e.target.value as SexType })}
                  className="mt-1 min-h-[44px] w-full rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 text-sm text-[var(--text-primary)]"
                >
                  <option value="unknown">Tidak diketahui</option>
                  <option value="female">Betina</option>
                  <option value="male">Jantan</option>
                </select>
              </div>

              <div>
                <label htmlFor="m-date" className="block text-xs font-semibold text-[var(--text-primary)]">
                  Tanggal Ukur
                </label>
                <input
                  id="m-date"
                  type="date"
                  value={form.captured_at}
                  onChange={(e) => setForm({ ...form, captured_at: e.target.value })}
                  className="num-tabular mt-1 min-h-[44px] w-full rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 text-sm text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="m-loc" className="block text-xs font-semibold text-[var(--text-primary)]">
                Lokasi Kandang / Kalang Rawa (opsional)
              </label>
              <input
                id="m-loc"
                type="text"
                placeholder="Nama desa atau kandang"
                value={form.farm_location}
                onChange={(e) => setForm({ ...form, farm_location: e.target.value })}
                className="mt-1 min-h-[44px] w-full rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label htmlFor="m-notes" className="block text-xs font-semibold text-[var(--text-primary)]">
                Catatan Lapangan (opsional)
              </label>
              <textarea
                id="m-notes"
                rows={2}
                placeholder="Kondisi ternak, jarak foto, atau catatan tambahan"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="mt-1 w-full rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] rounded-[8px] border border-[var(--border-control)] px-4 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="min-h-[44px] rounded-[8px] bg-[var(--brand-primary)] px-5 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
              >
                {isSubmitting ? "Menyimpan..." : "Simpan Pengukuran"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
