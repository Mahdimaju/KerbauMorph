"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Camera,
  CheckCircle,
  Crosshair,
  FilePdf,
  Ruler,
  XCircle,
} from "@phosphor-icons/react";
import { getArucoPdfUrl } from "@/lib/api";

export default function GuidePage() {
  const [markerId, setMarkerId] = useState(0);
  const [sizeCm, setSizeCm] = useState(20);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1
            className="font-bold tracking-tight text-[var(--text-primary)]"
            style={{ fontSize: "clamp(1.25rem, 1.1rem + 0.8vw, 1.625rem)" }}
          >
            Panduan Akuisisi Citra &amp; Kalibrasi ArUco Marker
          </h1>
          <p className="mt-1 max-w-[68ch] text-sm text-[var(--text-secondary)]">
            Kualitas sudut pemotretan menentukan akurasi ekstraksi rasio WH, HH, BL, CD, CBW serta konversi ke sentimeter. Ikuti pedoman berikut saat memotret di kandang kalang rawa.
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-[var(--brand-primary)] px-4 text-xs font-semibold text-white hover:bg-[var(--brand-primary-hover)]"
        >
          <Crosshair size={17} weight="bold" aria-hidden="true" />
          Buka Studio Ukur
        </Link>
      </div>

      {/* Editorial 2-Column Layout: Field Photography Guide + Printable ArUco Tool */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(320px,1fr)] lg:items-start">
        {/* Left: Field Acquisition Rules */}
        <div className="space-y-5">
          <section className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div className="flex items-center gap-2">
              <Camera size={20} weight="bold" className="text-[var(--brand-primary)]" aria-hidden="true" />
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Standar Pengambilan Foto Tampak Samping (Lateral)
              </h2>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-[8px] border border-[var(--status-suitable-fg)]/25 bg-[var(--status-suitable-bg)]/55 p-4">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-[var(--status-suitable-fg)]">
                  <CheckCircle size={18} weight="bold" aria-hidden="true" />
                  Kondisi Ideal (Layak Ukur)
                </h3>
                <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-[var(--text-primary)]">
                  <li>Posisikan kamera tegak lurus 90 derajat terhadap sisi tubuh kerbau, sejajar tinggi pundak.</li>
                  <li>Jaga jarak pemotretan sekitar 3 hingga 5 meter agar seluruh tubuh dari kepala sampai kuku terlihat utuh.</li>
                  <li>Usahakan kerbau berdiri di permukaan relatif datar dan tidak terlalu dalam terendam air atau lumpur.</li>
                  <li>Jika memakai papan ArUco atau tongkat ukur, letakkan sejajar bidang samping tubuh kerbau pada jarak yang sama dari kamera.</li>
                </ul>
              </div>

              <div className="rounded-[8px] border border-[var(--status-danger-fg)]/25 bg-[var(--status-danger-bg)]/60 p-4">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-[var(--status-danger-fg)]">
                  <XCircle size={18} weight="bold" aria-hidden="true" />
                  Kondisi yang Sebaiknya Dihindari
                </h3>
                <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-[var(--text-primary)]">
                  <li>Palang pagar kayu melintang di depan dada atau kaki (terdeteksi sebagai kategori occluded_fence).</li>
                  <li>Pemotretan terlalu dekat sehingga kepala, pinggul, atau kaki terpotong tepi bingkai (closeup_partial).</li>
                  <li>Sudut kamera serong dari depan atau belakang yang memendekkan proyeksi panjang badan (BL/WH).</li>
                  <li>Kerbau bertumpuk rapat dalam kawanan jauh tanpa pemisahan siluet individu.</li>
                </ul>
              </div>
            </div>

            <div className="mt-4 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              <strong className="text-[var(--text-primary)]">Validasi Model Screening DCNN:</strong> Sistem menggunakan arsitektur terbaik hasil evaluasi 5-Fold Stratified Group CV pada 256 citra Kerbau Rawa (DenseNet121, akurasi OOF <span className="num-tabular font-semibold text-[var(--text-primary)]">92,58%</span>, Macro-F1 <span className="num-tabular font-semibold text-[var(--text-primary)]">92,09%</span>) untuk memberi peringatan kelayakan secara otomatis sebelum pengukuran dicatat.
            </div>
          </section>

          <section className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              Standar Pengambilan Foto Tampak Atas (Dorsal) untuk CW &amp; HW
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
              Untuk mengekstrak lebar dada (CW) dan lebar pinggul (HW), ambil foto dari posisi tegak lurus di atas punggung kerbau (misalnya dari jembatan kandang kalang atau kamera/drone rendah). Pilih mode <strong className="text-[var(--text-primary)]">Tampak Atas</strong> di Studio agar sumbu tulang belakang dihitung otomatis menggunakan analisis komponen utama (PCA).
            </p>
          </section>
        </div>

        {/* Right: Printable ArUco Marker Generator Card */}
        <aside className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="flex items-center gap-2">
            <Ruler size={20} weight="bold" className="text-[var(--accent-calib)]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              Cetak Papan ArUco Marker
            </h2>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            Unduh PDF ukuran A4 berisi marker kamus <span className="num-tabular font-medium text-[var(--text-primary)]">DICT_4X4_50</span> dengan dimensi fisik presisi dan bilah cek penggaris 5,0 cm.
          </p>

          {/* Clean geometric preview of ArUco DICT_4X4_50 ID 0 */}
          <div className="my-4 flex flex-col items-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-page)] p-5">
            <svg
              viewBox="0 0 6 6"
              width={148}
              height={148}
              role="img"
              aria-label={`Pratinjau visual papan ArUco DICT_4X4_50 ukuran ${sizeCm} x ${sizeCm} cm`}
              className="border-4 border-white shadow-sm"
            >
              <rect width="6" height="6" fill="#111C19" />
              <rect x="1" y="1" width="1" height="1" fill="#FFFFFF" />
              <rect x="3" y="1" width="2" height="1" fill="#FFFFFF" />
              <rect x="2" y="2" width="1" height="1" fill="#FFFFFF" />
              <rect x="1" y="3" width="1" height="2" fill="#FFFFFF" />
              <rect x="4" y="3" width="1" height="1" fill="#FFFFFF" />
              <rect x="3" y="4" width="1" height="1" fill="#FFFFFF" />
            </svg>
            <span className="num-tabular mt-2.5 text-xs font-semibold text-[var(--text-primary)]">
              DICT_4X4_50 | ID #{markerId} | {sizeCm} x {sizeCm} cm
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="aruco-id" className="block text-xs font-semibold text-[var(--text-primary)]">
                Marker ID (0-49)
              </label>
              <input
                id="aruco-id"
                type="number"
                min={0}
                max={49}
                value={markerId}
                onChange={(e) => {
                  const v = parseInt(e.target.value, 10);
                  if (!Number.isNaN(v)) setMarkerId(Math.max(0, Math.min(49, v)));
                }}
                className="num-tabular mt-1 min-h-[44px] w-full rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="aruco-size" className="block text-xs font-semibold text-[var(--text-primary)]">
                Ukuran Sisi (cm)
              </label>
              <select
                id="aruco-size"
                value={sizeCm}
                onChange={(e) => setSizeCm(Number(e.target.value))}
                className="num-tabular mt-1 min-h-[44px] w-full rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm"
              >
                <option value={20}>20 x 20 cm (Standar)</option>
                <option value={15}>15 x 15 cm</option>
                <option value={10}>10 x 10 cm</option>
              </select>
            </div>
          </div>

          <a
            href={getArucoPdfUrl(markerId, sizeCm)}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[8px] bg-[var(--brand-primary)] px-4 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-primary-hover)]"
          >
            <FilePdf size={19} weight="bold" aria-hidden="true" />
            Unduh PDF ArUco {sizeCm} x {sizeCm} cm
          </a>

          <ol className="mt-4 list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-[var(--text-secondary)]">
            <li>Cetak PDF pada kertas A4 dengan pengaturan skala <strong className="text-[var(--text-primary)]">100% / Actual Size</strong> (matikan Fit to Page).</li>
            <li>Ukur bilah verifikasi 5,0 cm di bagian bawah kertas dengan penggaris fisik untuk memastikan skala cetak tepat.</li>
            <li>Laminasi matte (hindari pantulan kilau) dan tempelkan pada papan kaku agar marker tidak melengkung di lapangan.</li>
          </ol>
        </aside>
      </div>
    </div>
  );
}
