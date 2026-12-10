"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/shell/AppShell";
import { MissionComparePanel } from "@/components/mission/MissionComparePanel";
import { SimulationPanel } from "@/components/mission/SimulationPanel";
import { useActiveSession } from "@/hooks/useActiveSession";
import {
  useCompareScenariosMutation,
  useComparisonResultsQuery,
  useCreateScenarioMutation,
  useDuplicateScenarioMutation,
  useMissionProfilesQuery,
  useScenariosQuery,
  useSimulateTouchdownMutation,
  useSimulationResultsQuery,
} from "@/hooks/useLunarisQueries";
import { useWorkspaceStore } from "@/stores/workspaceStore";

export default function SimulationLabPage() {
  const router = useRouter();
  const { effectiveAnalysisId } = useActiveSession();
  const {
    selectedLanderProfileId,
    setSelectedLanderProfileId,
    landingScreeningMode,
    setLandingScreeningMode,
    selectedSimCandidateId,
    setSelectedSimCandidateId,
    selectedSampleIndex,
    setSelectedSampleIndex,
    setActiveJobId,
    theme,
  } = useWorkspaceStore();

  const [tab, setTab] = React.useState<"touchdown" | "compare">("touchdown");

  const profiles = useMissionProfilesQuery();
  const simResults = useSimulationResultsQuery(effectiveAnalysisId);
  const scenarios = useScenariosQuery(effectiveAnalysisId);
  const comparisons = useComparisonResultsQuery(effectiveAnalysisId);

  const runSim = useSimulateTouchdownMutation(effectiveAnalysisId);
  const createScenario = useCreateScenarioMutation(effectiveAnalysisId);
  const duplicateScenario = useDuplicateScenarioMutation(effectiveAnalysisId);
  const runCompare = useCompareScenariosMutation(effectiveAnalysisId);

  const landerProfiles = (profiles.data?.profiles ?? []).filter((p) => p.mission_kind !== "rover");

  return (
    <AppShell
      title="Simulation Lab"
      subtitle="Touchdown Exposure & Scenario Comparison"
      topBarActions={
        <div className="inline-flex rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5">
          <button
            type="button"
            onClick={() => setTab("touchdown")}
            className={`rounded px-2.5 py-1 text-xs font-medium ${
              tab === "touchdown" ? "bg-[var(--bg-surface)] text-[var(--text-primary)]" : "text-[var(--text-secondary)]"
            }`}
          >
            Touchdown Dispersion
          </button>
          <button
            type="button"
            onClick={() => setTab("compare")}
            className={`rounded px-2.5 py-1 text-xs font-medium ${
              tab === "compare" ? "bg-[var(--bg-surface)] text-[var(--text-primary)]" : "text-[var(--text-secondary)]"
            }`}
          >
            Scenario Comparison
          </button>
        </div>
      }
    >
      <div className="mx-auto max-w-6xl">
        {tab === "touchdown" ? (
          <SimulationPanel
            analysisId={effectiveAnalysisId}
            profiles={landerProfiles}
            selectedLanderProfileId={selectedLanderProfileId}
            onSelectLanderProfileId={setSelectedLanderProfileId}
            landingScreeningMode={landingScreeningMode}
            onSetLandingScreeningMode={setLandingScreeningMode}
            simulationResult={simResults.data?.latest ?? null}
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
            onSwitchTo2D={() => router.push("/workspace")}
            theme={theme}
          />
        ) : (
          <MissionComparePanel
            analysisId={effectiveAnalysisId}
            profiles={landerProfiles}
            selectedLanderProfileId={selectedLanderProfileId}
            scenarios={scenarios.data?.scenarios ?? []}
            comparisonResult={comparisons.data?.latest ?? null}
            isCreatingScenario={createScenario.isPending}
            isSubmittingComparison={runCompare.isPending}
            error={runCompare.error instanceof Error ? runCompare.error.message : null}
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
            theme={theme}
          />
        )}
      </div>
    </AppShell>
  );
}
