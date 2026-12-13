"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BookOpenText,
  ClockCounterClockwise,
  Crosshair,
} from "@phosphor-icons/react";
import { fetchHealth } from "@/lib/api";
import type { HealthResponse } from "@/lib/types";

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: typeof Crosshair;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Studio Ukur", shortLabel: "Studio", icon: Crosshair },
  { href: "/history", label: "Riwayat", shortLabel: "Riwayat", icon: ClockCounterClockwise },
  { href: "/guide", label: "Panduan Foto", shortLabel: "Panduan", icon: BookOpenText },
];

type HealthState =
  | { kind: "loading" }
  | { kind: "ready"; data: HealthResponse }
  | { kind: "offline" };

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [health, setHealth] = useState<HealthState>({ kind: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    fetchHealth(controller.signal)
      .then((data) => setHealth({ kind: "ready", data }))
      .catch(() => {
        if (!controller.signal.aborted) {
          setHealth({ kind: "offline" });
        }
      });
    return () => controller.abort();
  }, []);

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    if (href === "/history") return pathname.startsWith("/history") || pathname.startsWith("/buffalo/");
    return pathname.startsWith(href);
  };

  const renderStatus = () => {
    if (health.kind === "loading") {
      return (
        <span
          className="inline-flex items-center gap-2 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)]"
          role="status"
        >
          <span className="h-2 w-2 rounded-full bg-[var(--border-control)]" aria-hidden="true" />
          Memeriksa server
        </span>
      );
    }
    if (health.kind === "offline") {
      return (
        <span
          className="inline-flex items-center gap-2 rounded-[4px] border border-[var(--status-danger-fg)]/30 bg-[var(--status-danger-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--status-danger-fg)]"
          role="status"
        >
          <span className="h-2 w-2 rounded-full bg-[var(--status-danger-fg)]" aria-hidden="true" />
          Server Terputus
        </span>
      );
    }
    const devLabel = health.data.cuda_available ? "GPU" : "CPU";
    if (health.data.status === "degraded") {
      return (
        <span
          className="inline-flex items-center gap-2 rounded-[4px] border border-[var(--status-warning-fg)]/30 bg-[var(--status-warning-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--status-warning-fg)]"
          role="status"
          title={`Segmentasi: ${health.data.segmentation_backend}`}
        >
          <span className="h-2 w-2 rounded-full bg-[var(--status-warning-fg)]" aria-hidden="true" />
          API {devLabel} (Tanpa Screening)
        </span>
      );
    }
    return (
      <span
        className="inline-flex items-center gap-2 rounded-[4px] border border-[var(--status-suitable-fg)]/25 bg-[var(--status-suitable-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--status-suitable-fg)]"
        role="status"
        title={`${health.data.screening_arch ?? "DCNN"} + ${health.data.segmentation_backend}`}
      >
        <span className="h-2 w-2 rounded-full bg-[var(--status-suitable-fg)]" aria-hidden="true" />
        API {devLabel} Aktif
      </span>
    );
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg-page)] text-[var(--text-primary)]">
      <a href="#main-content" className="skip-link">
        Langsung ke konten utama
      </a>

      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex h-[52px] max-w-[1480px] items-center justify-between gap-3 px-3 sm:h-[56px] sm:px-5 lg:px-6">
          <Link
            href="/"
            className="flex min-h-[44px] items-center gap-2.5 rounded-[8px] pr-2 text-left transition-colors hover:opacity-90"
          >
            <img
              src="/brand/logo-mark.png"
              alt=""
              width={34}
              height={34}
              className="h-[34px] w-[34px] shrink-0 object-contain"
            />
            <span className="flex items-baseline gap-1 font-[family-name:var(--font-heading)] text-[17px] tracking-tight">
              <strong className="font-bold text-[var(--brand-primary)]">KERBAU</strong>
              <span className="font-medium text-[var(--brand-secondary)]">MORPH</span>
            </span>
          </Link>

          <nav aria-label="Navigasi utama" className="hidden items-center gap-1 sm:flex">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative inline-flex min-h-[44px] items-center gap-2 rounded-[8px] px-3.5 text-sm font-medium transition-colors ${
                    active
                      ? "bg-[var(--brand-primary-tint)] font-semibold text-[var(--brand-primary)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Icon size={18} weight={active ? "bold" : "regular"} aria-hidden="true" />
                  <span>{item.label}</span>
                  {active ? (
                    <span
                      className="absolute inset-x-3 bottom-0 h-[2.5px] rounded-t bg-[var(--brand-primary)]"
                      aria-hidden="true"
                    />
                  ) : null}
                </Link>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center">{renderStatus()}</div>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto w-full max-w-[1480px] flex-1 px-3 pt-3 pb-[calc(76px+env(safe-area-inset-bottom))] sm:px-5 sm:pt-4 sm:pb-8 lg:px-6 lg:pt-5"
      >
        {children}
      </main>

      {/* Mobile bottom navigation bar (< 640px) with reserved content clearance */}
      <nav
        aria-label="Navigasi ponsel"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] pb-[env(safe-area-inset-bottom)] sm:hidden"
      >
        <div className="grid h-[64px] grid-cols-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`relative flex flex-col items-center justify-center gap-1 text-xs font-medium ${
                  active
                    ? "font-semibold text-[var(--brand-primary)]"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                {active ? (
                  <span
                    className="absolute inset-x-6 top-0 h-[3px] rounded-b bg-[var(--brand-primary)]"
                    aria-hidden="true"
                  />
                ) : null}
                <Icon size={22} weight={active ? "bold" : "regular"} aria-hidden="true" />
                <span>{item.shortLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
