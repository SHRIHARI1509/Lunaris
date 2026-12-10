"use client";

import React from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Compass, X } from "lucide-react";
import { useWorkspaceStore } from "@/stores/workspaceStore";

const GUIDED_STEPS = [
  { href: "/", title: "Overview", hint: "Inspect the Apollo 17 mission readiness summary and quick launch cards." },
  { href: "/explorer", title: "Lunar Explorer", hint: "Switch between Global Globe, Regional 2D, and 3D DEM Terrain." },
  { href: "/analysis", title: "Analysis Studio", hint: "Configure datasets, inference profiles, and view the boulder catalogue." },
  { href: "/hazards", title: "Hazard Intelligence", hint: "Examine boulder density, rock abundance, and uncertainty gates." },
  { href: "/mission", title: "Mission Planner", hint: "Screen SE(2) spacecraft landing footprints and plan A* rover routes." },
  { href: "/simulation", title: "Simulation Lab", hint: "Run Monte Carlo or Sobol touchdown dispersion and compare scenarios." },
  { href: "/verification", title: "Verification Studio", hint: "Edit boulder polygons and commit immutable human review revisions." },
  { href: "/reports", title: "Reports & Exports", hint: "Inspect scientific deliverables and generate SHA-256 ZIP bundles." },
  { href: "/settings", title: "Settings", hint: "Configure theme, reduced motion, and experience modes." },
];

export function GuidedExperienceBar() {
  const pathname = usePathname();
  const router = useRouter();
  const { experienceLevel, setExperienceLevel, presentationMode } = useWorkspaceStore();

  if (experienceLevel !== "guided" || presentationMode) return null;

  const idx = Math.max(
    0,
    GUIDED_STEPS.findIndex((s) => (s.href === "/" ? pathname === "/" : pathname?.startsWith(s.href)))
  );
  const current = GUIDED_STEPS[idx] ?? GUIDED_STEPS[0];

  return (
    <div
      role="region"
      aria-label="Guided Experience Stepper"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--accent-primary)]/25 bg-[var(--accent-primary)]/8 px-4 py-2 text-xs"
    >
      <div className="flex min-w-0 items-center gap-2">
        <Compass className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
        <span className="font-mono-tech text-[11px] font-semibold text-[var(--accent-primary)]">
          Step {idx + 1}/{GUIDED_STEPS.length} · {current.title}
        </span>
        <span className="hidden truncate text-[var(--text-secondary)] md:inline">{current.hint}</span>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={idx === 0}
          onClick={() => router.push(GUIDED_STEPS[Math.max(0, idx - 1)].href)}
          className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] text-[var(--text-primary)] disabled:opacity-40"
        >
          <ArrowLeft className="h-3 w-3" />
          Prev
        </button>
        <button
          type="button"
          disabled={idx === GUIDED_STEPS.length - 1}
          onClick={() => router.push(GUIDED_STEPS[Math.min(GUIDED_STEPS.length - 1, idx + 1)].href)}
          className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] text-[var(--text-primary)] disabled:opacity-40"
        >
          Next
          <ArrowRight className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={() => setExperienceLevel("professional")}
          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          title="Exit Guided Mode"
        >
          <X className="h-3 w-3" />
          Pro Mode
        </button>
      </div>
    </div>
  );
}
