"use client";

import React, { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Award,
  Crosshair,
  GitCompare,
  Maximize2,
  SlidersHorizontal,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "@/components/shell/AppShell";
import { MissionComparePanel } from "@/components/mission/MissionComparePanel";
import { SimulationPanel } from "@/components/mission/SimulationPanel";
import { Button, EmptyState, StatTile } from "@/components/ui/Primitives";
import Regional2DCanvas from "@/components/viewer/Regional2DCanvas";
import { useActiveSession } from "@/hooks/useActiveSession";
import {
  useBoulderSpatialQuery,
  useCompareScenariosMutation,
  useComparisonResultsQuery,
  useCreateScenarioMutation,
  useDuplicateScenarioMutation,
  useLayersQuery,
  useMissionProfilesQuery,
  useScenariosQuery,
  useSimulateTouchdownMutation,
  useSimulationResultsQuery,
} from "@/hooks/useLunarisQueries";
import { useWorkspaceStore } from "@/stores/workspaceStore";
import type { TouchdownSimulationResult } from "@/types/lunaris";

type SimTab = "touchdown" | "compare" | "sensitivity" | "rankings";

const SIM_TABS: Array<{ id: SimTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "touchdown", label: "Touchdown Simulation", icon: Crosshair },
  { id: "compare", label: "Scenario Comparison", icon: GitCompare },
  { id: "sensitivity", label: "Sensitivity Analysis", icon: SlidersHorizontal },
  { id: "rankings", label: "Candidate Rankings", icon: Award },
];

function SimulationLabInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get("tab");
  const activeTab: SimTab =
    rawTab === "compare" || rawTab === "sensitivity" || rawTab === "rankings"
      ? rawTab
      : "touchdown";

  const { effectiveAnalysisId, activeAnalysis } = useActiveSession();
  const isCompleted =
    activeAnalysis?.execution_state === "COMPLETED" ||
    activeAnalysis?.execution_state === "COMPLETED_WITH_LIMITATIONS";
  const {
    selectedLanderProfileId,
    setSelectedLanderProfileId,
    landingScreeningMode,
    setLandingScreeningMode,
    selectedSimCandidateId,
    setSelectedSimCandidateId,
    selectedSampleIndex,
    setSelectedSampleIndex,
    selectedBoulderId,
    selectBoulder,
    hoveredBoulderId,
    setActiveJobId,
    theme,
  } = useWorkspaceStore();

  const profiles = useMissionProfilesQuery();
  const layers = useLayersQuery(isCompleted ? effectiveAnalysisId : null);
  const boulders = useBoulderSpatialQuery(
    isCompleted ? effectiveAnalysisId : null,
    { minConfidence: null, minDiameterM: null, geometryMode: "full" }
  );
  const simResults = useSimulationResultsQuery(isCompleted ? effectiveAnalysisId : null);
  const scenarios = useScenariosQuery(isCompleted ? effectiveAnalysisId : null);
  const comparisons = useComparisonResultsQuery(isCompleted ? effectiveAnalysisId : null);

  const runSim = useSimulateTouchdownMutation(effectiveAnalysisId);
  const createScenario = useCreateScenarioMutation(effectiveAnalysisId);
  const duplicateScenario = useDuplicateScenarioMutation(effectiveAnalysisId);
  const runCompare = useCompareScenariosMutation(effectiveAnalysisId);

  const landerProfiles = useMemo(
    () => (profiles.data?.profiles ?? []).filter((p) => p.mission_kind !== "rover"),
    [profiles.data]
  );

  const rawLatestSim = simResults.data?.latest ?? simResults.data?.results?.[0] ?? null;
  const latestSim: TouchdownSimulationResult | null =
    rawLatestSim && "candidates" in rawLatestSim ? rawLatestSim : null;
  const simCandidates = useMemo(() => latestSim?.candidates ?? [], [latestSim]);
  const activeSimCand = useMemo(
    () =>
      simCandidates.find((c) => c.candidate_id === selectedSimCandidateId) ??
      simCandidates[0] ??
      null,
    [simCandidates, selectedSimCandidateId]
  );

  const [cameraCommand, setCameraCommand] = useState<{ kind: string; seq: number } | null>(null);

  const enabledLayers = useMemo(
    () => ({ orthomosaic: true, boulder_overlay: true }),
    []
  );
  const layerOpacities = useMemo(() => ({ orthomosaic: 1, boulder_overlay: 0.72 }), []);

  const setTab = (t: SimTab) => {
    router.replace(`/simulation?tab=${t}`, { scroll: false });
  };

  const sensitivityBars = useMemo(
    () =>
      simCandidates.map((c) => ({
        label: `#${c.risk_rank} ${c.candidate_id.slice(0, 10)}`,
        pH: Number((c.exposure.p_h * 100).toFixed(2)),
        pU: Number((c.exposure.p_u * 100).toFixed(2)),
        pUnion: Number((c.exposure.p_h_or_u * 100).toFixed(2)),
        medClr: Number(c.exposure.clearance_quantiles.median_m.toFixed(2)),
      })),
    [simCandidates]
  );

  return (
    <AppShell
      title="Simulation Lab"
      subtitle="Touchdown Dispersion & Scenario Intelligence"
      topBarActions={
        <Button size="xs" variant="ghost" onClick={() => router.push("/mission")}>
          ← Mission Planner
        </Button>
      }
    >
      <div className="mx-auto max-w-[1440px] space-y-5">
        {/* Secondary Navigation inside main */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
          <div
            role="tablist"
            aria-label="Simulation Lab sections"
            className="inline-flex flex-wrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1"
          >
            {SIM_TABS.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          <span className="font-mono-tech text-[11px] text-[var(--text-secondary)]">
            {latestSim
              ? `${simCandidates.length} candidates evaluated`
              : "Conditional exposure only (mapped obstacle P(H) vs unvalidated terrain P(U))"}
          </span>
        </div>

        {/* Distinct Conditional Exposure KPIs */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile
            label="P(H) Mapped Obstacle"
            value={activeSimCand ? `${(activeSimCand.exposure.p_h * 100).toFixed(2)}%` : "—"}
            mono
            tone="cyan"
            hint="Conditional on mapped boulders"
          />
          <StatTile
            label="P(U) Unknown / Outside AOI"
            value={activeSimCand ? `${(activeSimCand.exposure.p_u * 100).toFixed(2)}%` : "—"}
            mono
            tone="amber"
            hint="Unobserved or unvalidated zones"
          />
          <StatTile
            label="P(H ∪ U) Combined Exposure"
            value={activeSimCand ? `${(activeSimCand.exposure.p_h_or_u * 100).toFixed(2)}%` : "—"}
            mono
            hint={
              activeSimCand
                ? `P(H ∩ U) overlap ${(activeSimCand.exposure.p_h_and_u * 100).toFixed(2)}%`
                : "Run dispersion simulation"
            }
          />
          <StatTile
            label="Median Clearance"
            value={
              activeSimCand
                ? `${activeSimCand.exposure.clearance_quantiles.median_m.toFixed(2)} m`
                : "—"
            }
            mono
            hint={
              activeSimCand
                ? `P05 ${activeSimCand.exposure.clearance_quantiles.p05_m.toFixed(2)}m`
                : "Awaiting touchdown samples"
            }
          />
        </div>

        {activeTab === "touchdown" && (
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Large 2D Dispersion Canvas */}
            <div className="lg:col-span-7 xl:col-span-8">
              <div className="relative h-[460px] overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:h-[640px]">
                <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex items-center justify-between">
                  <div className="pointer-events-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-2.5 py-1 font-mono-tech text-[11px] text-[var(--text-secondary)] backdrop-blur-md">
                    Dispersion Contours (1σ / 95% / 3σ) + Sampled Touchdowns
                  </div>
                  <button
                    type="button"
                    onClick={() => setCameraCommand({ kind: "fit", seq: Date.now() })}
                    className="pointer-events-auto inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-2.5 py-1 text-[11px] text-[var(--text-secondary)] backdrop-blur-md hover:text-[var(--text-primary)]"
                  >
                    <Maximize2 className="h-3 w-3" />
                    Fit
                  </button>
                </div>

                {isCompleted && effectiveAnalysisId ? (
                  <Regional2DCanvas
                    analysisId={effectiveAnalysisId}
                    layers={layers.data?.layers ?? []}
                    enabledLayers={enabledLayers}
                    layerOpacities={layerOpacities}
                    boulders={boulders.data?.features ?? []}
                    selectedBoulderId={selectedBoulderId}
                    hoveredBoulderId={hoveredBoulderId}
                    showPolygons={true}
                    showCentroids={false}
                    activeInspectLayerId="orthomosaic"
                    cameraCommand={cameraCommand}
                    simulationResult={latestSim}
                    selectedSimCandidateId={activeSimCand?.candidate_id ?? null}
                    selectedSampleIndex={selectedSampleIndex}
                    onSelectSampleIndex={setSelectedSampleIndex}
                    onSelectBoulder={selectBoulder}
                    onSelectCell={() => {}}
                  />
                ) : (
                  <div className="flex h-full items-center justify-center p-6">
                    <EmptyState
                      title="Completed Analysis Required"
                      description="Complete or select an Apollo 17 analysis in Analysis Studio to run Monte Carlo / Sobol touchdown dispersion."
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Right Control & Stats Column */}
            <div className="lg:col-span-5 xl:col-span-4">
              <SimulationPanel
                analysisId={effectiveAnalysisId}
                profiles={landerProfiles}
                selectedLanderProfileId={selectedLanderProfileId}
                onSelectLanderProfileId={setSelectedLanderProfileId}
                landingScreeningMode={landingScreeningMode}
                onSetLandingScreeningMode={setLandingScreeningMode}
                simulationResult={latestSim}
                selectedCandidateId={selectedSimCandidateId}
                onSelectCandidateId={setSelectedSimCandidateId}
                selectedSampleIndex={selectedSampleIndex}
                onSelectSampleIndex={setSelectedSampleIndex}
                isSubmitting={runSim.isPending}
                error={runSim.error instanceof Error ? runSim.error.message : null}
                    onRunSimulation={(payload) =>
                  runSim.mutate(payload, {
                    onSuccess: (res) => {
                      if (res?.job_id) setActiveJobId(res.job_id);
                    },
                  })
                }
                onSwitchTo2D={() => {}}
                theme={theme}
              />
            </div>
          </div>
        )}

        {activeTab === "compare" && (
          <MissionComparePanel
            analysisId={effectiveAnalysisId}
            profiles={landerProfiles}
            selectedLanderProfileId={selectedLanderProfileId}
            scenarios={scenarios.data?.scenarios ?? []}
            comparisonResult={comparisons.data?.latest ?? null}
            theme={theme}
            isCreatingScenario={createScenario.isPending}
            isSubmittingComparison={runCompare.isPending}
            error={
              (createScenario.error instanceof Error && createScenario.error.message) ||
              (runCompare.error instanceof Error && runCompare.error.message) ||
              null
            }
            onCreateScenario={(payload) => createScenario.mutate(payload)}
            onDuplicateScenario={(scenarioId, label) =>
              duplicateScenario.mutate({ scenarioId, label })
            }
            onRunComparison={(payload) =>
              runCompare.mutate(payload, {
                onSuccess: (res) => {
                  if (res?.job_id) setActiveJobId(res.job_id);
                },
              })
            }
          />
        )}

        {activeTab === "sensitivity" && (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Discrete Candidate Sensitivity Breakdown
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Discrete comparison of evaluated candidates — no interpolated continuous curves are fabricated.
                </p>
              </div>
              <Button size="xs" variant="ghost" onClick={() => setTab("touchdown")}>
                Adjust Dispersion &amp; Re-run →
              </Button>
            </div>

            {sensitivityBars.length === 0 ? (
              <EmptyState
                title="No Dispersion Candidates Yet"
                description="Run a Touchdown Simulation first to compare discrete P(H), P(U), and P(H ∪ U) across candidates."
              />
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={sensitivityBars}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                    <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} unit="%" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#11151e",
                        borderColor: "rgba(148,163,184,0.25)",
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="pH" name="P(H) Mapped %" fill="#65d9f0" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="pU" name="P(U) Unknown %" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="pUnion" name="P(H ∪ U) %" fill="#9c8cff" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        )}

        {activeTab === "rankings" && (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Simulated Candidate Pareto Rankings
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Explicitly separates mapped obstacle contact P(H), unknown terrain P(U), and combined exposure P(H ∪ U).
                </p>
              </div>
            </div>

            {simCandidates.length === 0 ? (
              <EmptyState
                title="No Ranked Candidates Available"
                description="Run a Monte Carlo or Sobol simulation in Touchdown Simulation to populate rankings."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--border-subtle)] font-mono-tech text-[11px] text-[var(--text-secondary)]">
                    <tr>
                      <th className="py-2 pr-3">Rank</th>
                      <th className="py-2 pr-3">Candidate</th>
                      <th className="py-2 pr-3">Pose θ</th>
                      <th className="py-2 pr-3">P(H)</th>
                      <th className="py-2 pr-3">P(U)</th>
                      <th className="py-2 pr-3">P(H ∪ U)</th>
                      <th className="py-2 pr-3">Med Clr</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] font-mono-tech">
                    {simCandidates.map((c) => (
                      <tr key={c.candidate_id} className="hover:bg-[var(--bg-elevated)]/60">
                        <td className="py-2.5 pr-3 font-semibold text-[var(--accent-primary)]">
                          #{c.risk_rank}
                        </td>
                        <td className="py-2.5 pr-3 text-[var(--text-primary)]">
                          {c.candidate_id}
                          {c.pareto_optimal && (
                            <span className="ml-2 rounded bg-[var(--accent-secondary)]/20 px-1.5 py-0.5 font-sans text-[10px] text-[var(--accent-secondary)]">
                              Pareto
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-[var(--text-secondary)]">{c.theta_deg.toFixed(0)}°</td>
                        <td className="py-2.5 pr-3 text-[var(--text-primary)]">
                          {(c.exposure.p_h * 100).toFixed(2)}%
                        </td>
                        <td className="py-2.5 pr-3 text-[var(--status-amber-text)]">
                          {(c.exposure.p_u * 100).toFixed(2)}%
                        </td>
                        <td className="py-2.5 pr-3 text-[var(--accent-primary)]">
                          {(c.exposure.p_h_or_u * 100).toFixed(2)}%
                        </td>
                        <td className="py-2.5 pr-3 text-[var(--text-primary)]">
                          {c.exposure.clearance_quantiles.median_m.toFixed(2)} m
                        </td>
                        <td className="py-2.5 text-right font-sans">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedSimCandidateId(c.candidate_id);
                              setTab("touchdown");
                            }}
                            className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-primary)] hover:border-[var(--accent-primary)]"
                          >
                            Inspect Map
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function SimulationLabPage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-[var(--text-secondary)]">Loading Simulation Lab…</div>}>
      <SimulationLabInner />
    </Suspense>
  );
}
