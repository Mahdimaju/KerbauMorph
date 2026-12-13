"use client";

import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Crosshair,
  FilePdf,
  WarningCircle,
} from "@phosphor-icons/react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fetchBuffaloProfile, getMeasurementPdfUrl, resolveApiUrl } from "@/lib/api";
import { fmtVal, formatShortDate } from "@/lib/morphoMath";
import type { BuffaloProfileResponse } from "@/lib/types";

const AGE_LABELS: Record<string, string> = {
  adult: "Dewasa",
  juvenile: "Muda",
  calf: "Pedet",
  unknown: "Tidak diketahui",
};

const SEX_LABELS: Record<string, string> = {
  female: "Betina",
  male: "Jantan",
  unknown: "Tidak diketahui",
};

export default function BuffaloProfilePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const decodedCode = decodeURIComponent(code);

  const [profile, setProfile] = useState<BuffaloProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetchBuffaloProfile(decodedCode)
      .then(setProfile)
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Profil kerbau tidak ditemukan.")
      )
      .finally(() => setLoading(false));
  }, [decodedCode]);

  const cmTrendData = useMemo(() => {
    if (!profile) return [];
    return profile.measurements
      .filter((m) => m.view_mode === "lateral" && m.metrics?.wh_cm !== null && m.metrics?.wh_cm !== undefined)
      .map((m) => ({
        date: formatShortDate(m.captured_at),
        WH_cm: m.metrics?.wh_cm ?? null,
        BL_cm: m.metrics?.bl_cm ?? null,
        CC_cm: m.metrics?.cc_proxy_cm ?? null,
      }));
  }, [profile]);

  const ratioTrendData = useMemo(() => {
    if (!profile) return [];
    return profile.measurements
      .filter((m) => m.view_mode === "lateral" && m.metrics?.bl_to_wh !== null && m.metrics?.bl_to_wh !== undefined)
      .map((m) => ({
        date: formatShortDate(m.captured_at),
        BL_WH: m.metrics?.bl_to_wh ?? null,
        HH_WH: m.metrics?.hh_to_wh ?? null,
      }));
  }, [profile]);

  if (loading) {
    return (
      <div
        role="status"
        className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-secondary)]"
      >
        Memuat profil dan riwayat pertumbuhan {decodedCode}...
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="space-y-4">
        <Link
          href="/history"
          className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[var(--brand-primary)] hover:underline"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Kembali ke Riwayat
        </Link>
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-[12px] border border-[var(--status-danger-fg)]/35 bg-[var(--status-danger-bg)] p-5 text-sm text-[var(--status-danger-fg)]"
        >
          <WarningCircle size={20} weight="bold" aria-hidden="true" />
          <span>{error || "Profil kerbau tidak ditemukan."}</span>
        </div>
      </div>
    );
  }

  const b = profile.buffalo;

  return (
    <div className="space-y-5">
      <div>
        <Link
          href="/history"
          className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-semibold text-[var(--brand-primary)] hover:underline"
        >
          <ArrowLeft size={15} aria-hidden="true" />
          Kembali ke Riwayat
        </Link>
      </div>

      {/* Profile Header */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1
              className="num-tabular font-bold text-[var(--text-primary)]"
              style={{ fontSize: "clamp(1.25rem, 1.1rem + 0.8vw, 1.625rem)" }}
            >
              {b.buffalo_code}
            </h1>
            {b.name ? (
              <span className="text-base font-semibold text-[var(--text-secondary)]">
                ({b.name})
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Usia: <strong className="text-[var(--text-primary)]">{AGE_LABELS[b.age_group] ?? b.age_group}</strong>
            {" | "}Kelamin: <strong className="text-[var(--text-primary)]">{SEX_LABELS[b.sex] ?? b.sex}</strong>
            {" | "}Lokasi: <strong className="text-[var(--text-primary)]">{b.farm_location || "-"}</strong>
            {" | "}Total sesi: <strong className="num-tabular text-[var(--text-primary)]">{profile.session_count}</strong>
          </p>
        </div>

        <Link
          href={`/?buffalo_code=${encodeURIComponent(b.buffalo_code)}`}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-[var(--brand-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)]"
        >
          <Crosshair size={18} weight="bold" aria-hidden="true" />
          Ukur Sesi Baru
        </Link>
      </section>

      {/* Growth Trend Charts */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <h2 className="text-[15px] font-bold text-[var(--text-primary)]">
            Perkembangan Tinggi Pundak (WH) dan Panjang Badan (BL) dalam cm
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Hanya mencakup sesi tampak samping yang telah terkalibrasi sentimeter (2-Klik atau ArUco).
          </p>

          {cmTrendData.length >= 2 ? (
            <div className="mt-4 h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={cmTrendData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#C5D1CD" />
                  <XAxis dataKey="date" tick={{ fill: "#445450", fontSize: 12 }} />
                  <YAxis tick={{ fill: "#445450", fontSize: 12 }} unit=" cm" />
                  <Tooltip />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="WH_cm"
                    name="Tinggi Pundak (WH)"
                    stroke="#145C4F"
                    strokeWidth={2.5}
                    isAnimationActive={false}
                    dot={{ r: 4, fill: "#145C4F" }}
                  />
                  <Line
                    type="monotone"
                    dataKey="BL_cm"
                    name="Panjang Badan (BL)"
                    stroke="#284B63"
                    strokeWidth={2.5}
                    strokeDasharray="6 3"
                    isAnimationActive={false}
                    dot={{ r: 4, fill: "#284B63" }}
                  />
                  <Line
                    type="monotone"
                    dataKey="CC_cm"
                    name="Est. Lingkar Dada (CC*)"
                    stroke="#9A4407"
                    strokeWidth={2}
                    strokeDasharray="2 2"
                    isAnimationActive={false}
                    dot={{ r: 3.5, fill: "#9A4407" }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="mt-4 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-page)] p-5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Minimal 2 sesi pengukuran tampak samping terkalibrasi cm diperlukan untuk menampilkan grafik tren pertumbuhan. Saat ini tersedia {cmTrendData.length} sesi terkalibrasi.
            </div>
          )}
        </div>

        <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <h2 className="text-[15px] font-bold text-[var(--text-primary)]">
            Stabilitas Rasio Proporsi Tubuh (BL/WH dan HH/WH) antar Sesi
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Rasio bebas skala kamera sehingga seluruh sesi tampak samping dapat dibandingkan langsung.
          </p>

          {ratioTrendData.length >= 2 ? (
            <div className="mt-4 h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={ratioTrendData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#C5D1CD" />
                  <XAxis dataKey="date" tick={{ fill: "#445450", fontSize: 12 }} />
                  <YAxis tick={{ fill: "#445450", fontSize: 12 }} domain={["auto", "auto"]} />
                  <Tooltip />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="BL_WH"
                    name="Rasio BL/WH"
                    stroke="#145C4F"
                    strokeWidth={2.5}
                    isAnimationActive={false}
                    dot={{ r: 4, fill: "#145C4F" }}
                  />
                  <Line
                    type="monotone"
                    dataKey="HH_WH"
                    name="Rasio HH/WH"
                    stroke="#284B63"
                    strokeWidth={2.5}
                    strokeDasharray="6 3"
                    isAnimationActive={false}
                    dot={{ r: 4, fill: "#284B63" }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="mt-4 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-page)] p-5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Tambahkan minimal 2 sesi tampak samping untuk melihat perbandingan rasio proporsi antar waktu. Saat ini tersedia {ratioTrendData.length} sesi.
            </div>
          )}
        </div>
      </section>

      {/* Session Timeline */}
      <section className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <h2 className="text-[15px] font-bold text-[var(--text-primary)]">
          Linimasa Sesi Pengukuran ({profile.measurements.length})
        </h2>
        <div className="mt-3 space-y-3">
          {profile.measurements.map((m) => {
            const thumb = resolveApiUrl(m.annotated_image_url || m.image_url);
            return (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5"
              >
                <div className="flex items-center gap-3">
                  <div className="h-14 w-20 shrink-0 overflow-hidden rounded-[6px] border border-[var(--border-subtle)] bg-[#131918]">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={`Sesi #${m.id}`}
                        width={80}
                        height={56}
                        className="h-full w-full object-cover"
                      />
                    ) : null}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      {formatShortDate(m.captured_at)} (Sesi #{m.id})
                    </p>
                    <p className="num-tabular mt-0.5 text-xs text-[var(--text-secondary)]">
                      {m.view_mode === "dorsal"
                        ? `Tampak Atas | CW/HW ${fmtVal(m.metrics?.cw_to_hw, 3)}`
                        : `WH ${m.metrics?.wh_cm ? `${fmtVal(m.metrics.wh_cm, 1)} cm` : `${fmtVal(m.metrics?.wh_px, 0)} px`} | BL ${m.metrics?.bl_cm ? `${fmtVal(m.metrics.bl_cm, 1)} cm` : `${fmtVal(m.metrics?.bl_px, 0)} px`} | BL/WH ${fmtVal(m.metrics?.bl_to_wh, 3)}`}
                    </p>
                    {m.notes ? (
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{m.notes}</p>
                    ) : null}
                  </div>
                </div>
                <a
                  href={getMeasurementPdfUrl(m.id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  <FilePdf size={15} aria-hidden="true" />
                  Unduh PDF
                </a>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
