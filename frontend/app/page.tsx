"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Compass,
  Database,
  Globe,
  Layers,
  Moon,
  ShieldAlert,
  Sparkles,
  Sun,
} from "lucide-react";
import { ConnectionAndGateBar } from "@/components/feedback/ConnectionAndGateBar";
import { Button, PanelCard } from "@/components/ui/Primitives";
import { useAnalysesQuery, useDatasetsQuery, useHealthQuery, useReadinessQuery } from "@/hooks/useLunarisQueries";
import { useWorkspaceStore } from "@/stores/workspaceStore";

export default function LunarisEntryPage() {
  const router = useRouter();
  const { theme, toggleTheme, setActiveDatasetId, setActiveAnalysisId, setGlobeMode } = useWorkspaceStore();
  const health = useHealthQuery();
  const readiness = useReadinessQuery();
  const datasets = useDatasetsQuery();
  const analyses = useAnalysesQuery();

  React.useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  const demoAnalysis =
    analyses.data?.find((a) => a.dataset_id === "apollo17" && a.is_demonstration) ??
    analyses.data?.find((a) => a.dataset_id === "apollo17") ??
    null;

  const openApollo17Demo = () => {
    setActiveDatasetId("apollo17");
    if (demoAnalysis) {
      setActiveAnalysisId(demoAnalysis.analysis_id);
    }
    setGlobeMode("discovery");
    router.push("/workspace?demo=apollo17");
  };

  return (
    <div className="lunar-grid-backdrop min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Top Bar */}
      <header className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-6 py-3 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-md border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/10 text-[var(--accent-primary)]">
              <Moon className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display text-base font-bold tracking-wide">LUNARIS</span>
                <span className="rounded border border-[var(--accent-secondary)]/40 bg-[var(--accent-secondary)]/12 px-1.5 py-0.5 font-mono-tech text-[10px] text-[var(--accent-secondary)]">
                  V3.1 FINALS
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Lunar Boulder Hazard Mapper — Planetary Mission Control
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <ConnectionAndGateBar
              health={health.data}
              readiness={readiness.data}
              isError={health.isError}
              onRefresh={() => {
                void health.refetch();
                void readiness.refetch();
              }}
            />
            <Button
              size="xs"
              variant="secondary"
              onClick={toggleTheme}
              aria-label="Toggle light or dark theme"
              title="Switch dark / light theme"
            >
              {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </Button>
          </div>
        </div>
      </header>

      {/* Main Hero + Workstation Entry */}
      <main className="mx-auto grid max-w-6xl gap-6 px-6 py-8 lg:grid-cols-12">
        <div className="flex flex-col justify-between gap-6 lg:col-span-7">
          <div>
            <div className="inline-flex items-center gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono-tech text-[11px] text-[var(--accent-primary)]">
              <Compass className="h-3.5 w-3.5" />
              <span>IAU_2015:30100 SPHERICAL MOON • R = 1,737,400 m</span>
            </div>

            <h1 className="mt-4 font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
              Lunar Surface Boulder Segmentation, Geodesy &amp; Dynamic Hazard Workstation
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
              Built for the STARFORGE SW-1 Lunar Boulder Hazard Mapper specification. Inspect LROC
              orthomosaics on the true Moon sphere, filter physically measured boulder catalogues,
              tune hazard thresholds in real time without re-running inference, and audit evidence
              provenance across 19 scientific layers.
            </p>

            {/* Primary Actions */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Button variant="primary" size="md" onClick={openApollo17Demo}>
                Open Apollo 17 Demonstration
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button
                variant="secondary"
                size="md"
                onClick={() => {
                  setActiveDatasetId("apollo17");
                  if (demoAnalysis) setActiveAnalysisId(demoAnalysis.analysis_id);
                  router.push("/workspace?demo=apollo17&tour=1");
                }}
              >
                Guided Tour (16 Steps)
              </Button>
              <Link href="/workspace?action=new-analysis">
                <Button variant="secondary" size="md">
                  <Sparkles className="h-4 w-4 text-[var(--accent-secondary)]" />
                  Start New Analysis
                </Button>
              </Link>
              <Link href="/workspace">
                <Button variant="ghost" size="md">
                  Enter Mission Workspace
                </Button>
              </Link>
            </div>
          </div>

          {/* Honest System Status Strip */}
          <div className="grid gap-3 sm:grid-cols-3">
            <PanelCard className="p-3">
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--accent-primary)]">
                <Globe className="h-4 w-4" />
                <span>Offline Discovery Ready</span>
              </div>
              <p className="mt-1.5 text-[11px] text-[var(--text-secondary)]">
                Spherical Moon ellipsoid (<code className="font-mono-tech">1,737.4 km</code>) +{" "}
                <code className="font-mono-tech">lunaris-local-pyramid-v1</code> regional tiles run with zero internet tokens.
              </p>
            </PanelCard>
            <PanelCard className="p-3">
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--accent-secondary)]">
                <Layers className="h-4 w-4" />
                <span>19 Scientific Layers</span>
              </div>
              <p className="mt-1.5 text-[11px] text-[var(--text-secondary)]">
                Dynamic hazards preserve <code className="font-mono-tech">UNKNOWN</code> uncertainty flags,
                native <code className="font-mono-tech">2.0 m/px</code> DEM scale honesty, and{" "}
                <code className="font-mono-tech">null</code> heights.
              </p>
            </PanelCard>
            <PanelCard className="p-3">
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--status-amber-text)]">
                <Database className="h-4 w-4" />
                <span>Local Backend State</span>
              </div>
              <p className="mt-1.5 font-mono-tech text-[11px] text-[var(--text-secondary)]">
                {datasets.data ? `${datasets.data.length} dataset(s)` : "Connecting..."} •{" "}
                {demoAnalysis
                  ? `Cached Apollo 17 (${demoAnalysis.execution_state})`
                  : "Demo ready to launch"}
              </p>
            </PanelCard>
          </div>
        </div>

        {/* Authentic Apollo 17 Preview Panel */}
        <div className="lg:col-span-5">
          <PanelCard className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3.5 py-2.5">
              <div>
                <p className="font-display text-xs font-semibold uppercase tracking-wider">
                  Apollo 17 Taurus-Littrow AOI
                </p>
                <p className="font-mono-tech text-[11px] text-[var(--text-secondary)]">
                  20.1908 deg N, 30.7717 deg E • 0.6 m/px NAC Orthomosaic
                </p>
              </div>
              <span className="rounded border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/10 px-2 py-0.5 font-mono-tech text-[10px] text-[var(--accent-primary)]">
                REAL DATA
              </span>
            </div>

            <div className="relative aspect-square w-full bg-[#05070c]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={
                  health.data?.status === "ok"
                    ? `${process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000"}/v1/datasets/apollo17/preview?max_dim=512`
                    : "/assets/apollo17-preview.png"
                }
                alt="Apollo 17 Taurus-Littrow Lunar Reconnaissance Orbiter Narrow Angle Camera orthomosaic preview"
                className="h-full w-full object-cover"
              />
              <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between rounded border border-[var(--border-subtle)] bg-[#080b12]/85 px-2.5 py-1.5 font-mono-tech text-[10px] text-[#edf2f7]">
                <span>504 x 504 m AOI • 840 x 840 px</span>
                <span>DEM 2.0 m/px</span>
              </div>
            </div>

            <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-[11px] text-[var(--text-secondary)]">
              <div className="flex items-start gap-2">
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#f2d27f]" />
                <p>
                  <strong className="text-[var(--text-primary)]">Provisional Working Model:</strong>{" "}
                  Fallback detector <span className="font-mono-tech">EXP-C (yolo26s-seg)</span> is active for
                  research evaluation. Stage 02 G1 &amp; Stage 03 G2 gates remain <span className="font-mono-tech">NOT_PASSED</span>;
                  outputs do not constitute landing certification.
                </p>
              </div>
            </div>
          </PanelCard>
        </div>
      </main>
    </div>
  );
}
