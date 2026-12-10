"use client";

import React from "react";
import Link from "next/link";
import { Upload } from "lucide-react";
import { AppShell } from "@/components/shell/AppShell";
import { BoulderCatalogueTable } from "@/components/scientific/BoulderCatalogueTable";
import { Button, EmptyState, StatTile } from "@/components/ui/Primitives";
import { useActiveSession } from "@/hooks/useActiveSession";
import { useBoulderSpatialQuery } from "@/hooks/useLunarisQueries";
import { useWorkspaceStore } from "@/stores/workspaceStore";

export default function AnalysisStudioPage() {
  const { analyses, activeAnalysis, effectiveAnalysisId, effectiveDatasetId } = useActiveSession();
  const {
    selectedBoulderId,
    hoveredBoulderId,
    selectBoulder,
    setHoveredBoulder,
    boulderFilters,
    setActiveAnalysisId,
    setActiveDatasetId,
  } = useWorkspaceStore();

  const spatial = useBoulderSpatialQuery(effectiveAnalysisId, boulderFilters);
  const boulders = spatial.data?.features ?? [];

  return (
    <AppShell
      title="Analysis Studio"
      subtitle="Sessions, Inference & Boulder Catalogue"
      topBarActions={
        <Link href="/workspace?action=new-analysis">
          <Button size="xs" variant="primary">
            <Upload className="h-3.5 w-3.5" />
            New Analysis / Upload
          </Button>
        </Link>
      }
    >
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label="Active Dataset" value={effectiveDatasetId} />
          <StatTile label="Active Session" value={activeAnalysis?.analysis_id ?? "None"} mono />
          <StatTile label="Mapped Boulders" value={boulders.length} mono tone="cyan" />
          <StatTile label="Active Profile" value={activeAnalysis?.inference_profile ?? "regional_scan"} />
        </div>

        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">Analysis History</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-strong)] text-[11px] uppercase text-[var(--text-secondary)]">
                  <th className="py-2 pr-4">Session ID</th>
                  <th className="py-2 pr-4">Dataset</th>
                  <th className="py-2 pr-4">Profile</th>
                  <th className="py-2 pr-4">Revision</th>
                  <th className="py-2 pr-4">State</th>
                </tr>
              </thead>
              <tbody>
                {analyses.map((a) => {
                  const selected = a.analysis_id === effectiveAnalysisId;
                  return (
                    <tr
                      key={a.analysis_id}
                      onClick={() => {
                        setActiveAnalysisId(a.analysis_id);
                        if (a.dataset_id) setActiveDatasetId(a.dataset_id);
                      }}
                      className={`cursor-pointer border-b border-[var(--border-subtle)]/60 transition-colors ${
                        selected ? "bg-[var(--accent-primary)]/10" : "hover:bg-[var(--bg-elevated)]"
                      }`}
                    >
                      <td className="font-mono-tech py-2 pr-4 text-[var(--accent-primary)]">{a.analysis_id}</td>
                      <td className="py-2 pr-4">{a.dataset_id}</td>
                      <td className="py-2 pr-4">{a.inference_profile}</td>
                      <td className="font-mono-tech py-2 pr-4">{a.active_revision_id}</td>
                      <td className="py-2 pr-4">{a.execution_state}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {boulders.length > 0 ? (
          <BoulderCatalogueTable
            boulders={boulders}
            selectedBoulderId={selectedBoulderId}
            hoveredBoulderId={hoveredBoulderId}
            onSelectBoulder={selectBoulder}
            onHoverBoulder={setHoveredBoulder}
          />
        ) : (
          <EmptyState
            title="No boulder candidates loaded"
            description="Select an analysis session above or run a new analysis to populate the physical boulder catalogue."
          />
        )}
      </div>
    </AppShell>
  );
}
