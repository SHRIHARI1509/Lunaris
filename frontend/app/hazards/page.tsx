"use client";

import React from "react";
import { AppShell } from "@/components/shell/AppShell";
import { HazardControlsPanel } from "@/components/hazards/HazardControlsPanel";
import { EvidenceDashboardPanel } from "@/components/scientific/EvidenceDashboardPanel";
import { useActiveSession } from "@/hooks/useActiveSession";
import {
  useAnalysisDetailQuery,
  useBoulderSpatialQuery,
  useDatasetMetadataQuery,
  useEvidenceSummaryQuery,
  useHazardRecalculateMutation,
  useHazardSummaryQuery,
  useModelDetailQuery,
  useModelsQuery,
} from "@/hooks/useLunarisQueries";
import { useWorkspaceStore } from "@/stores/workspaceStore";

export default function HazardIntelligencePage() {
  const { effectiveAnalysisId, effectiveDatasetId } = useActiveSession();
  const { boulderFilters, hazardDraft, updateHazardDraft, resetHazardDraft, selectedModelId, theme } =
    useWorkspaceStore();

  const detail = useAnalysisDetailQuery(effectiveAnalysisId);
  const dataset = useDatasetMetadataQuery(effectiveDatasetId);
  const models = useModelsQuery();
  const modelDetail = useModelDetailQuery(selectedModelId);
  const spatial = useBoulderSpatialQuery(effectiveAnalysisId, boulderFilters);
  const hazardSummary = useHazardSummaryQuery(effectiveAnalysisId);
  const evidenceSummary = useEvidenceSummaryQuery(effectiveAnalysisId);
  const recalc = useHazardRecalculateMutation(effectiveAnalysisId);

  const [tab, setTab] = React.useState<"hazards" | "evidence">("hazards");

  return (
    <AppShell
      title="Hazard Intelligence"
      subtitle="Dynamic Thresholds, Uncertainty & Model Evidence"
      topBarActions={
        <div className="inline-flex rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5">
          <button
            type="button"
            onClick={() => setTab("hazards")}
            className={`rounded px-2.5 py-1 text-xs font-medium ${
              tab === "hazards" ? "bg-[var(--bg-surface)] text-[var(--text-primary)]" : "text-[var(--text-secondary)]"
            }`}
          >
            Hazard Mapping
          </button>
          <button
            type="button"
            onClick={() => setTab("evidence")}
            className={`rounded px-2.5 py-1 text-xs font-medium ${
              tab === "evidence" ? "bg-[var(--bg-surface)] text-[var(--text-primary)]" : "text-[var(--text-secondary)]"
            }`}
          >
            Scientific Evidence
          </button>
        </div>
      }
    >
      <div className="mx-auto max-w-6xl">
        {tab === "hazards" ? (
          <HazardControlsPanel
            draft={hazardDraft}
            summary={hazardSummary.data}
            isPending={recalc.isPending}
            error={recalc.error instanceof Error ? recalc.error.message : null}
            onUpdateDraft={updateHazardDraft}
            onApply={(overrideCfg) => recalc.mutate(overrideCfg ?? hazardDraft)}
            onReset={() => resetHazardDraft()}
          />
        ) : (
          <EvidenceDashboardPanel
            analysis={detail.data}
            dataset={dataset.data}
            modelDetail={modelDetail.data}
            modelsList={models.data ?? []}
            boulders={spatial.data?.features ?? []}
            evidenceSummary={evidenceSummary.data}
            theme={theme}
          />
        )}
      </div>
    </AppShell>
  );
}
