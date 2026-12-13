import { Suspense } from "react";
import { StudioWorkspace } from "@/components/StudioWorkspace";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-sm text-[var(--text-secondary)]">
          Memuat Studio Pengukuran Morfometrik...
        </div>
      }
    >
      <StudioWorkspace />
    </Suspense>
  );
}
