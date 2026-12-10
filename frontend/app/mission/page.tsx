"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/shell/AppShell";
import { MissionCompatibilityPanel } from "@/components/scientific/MissionCompatibilityPanel";
import { Button, StatTile } from "@/components/ui/Primitives";
import { useActiveSession } from "@/hooks/useActiveSession";
import {
  useDatasetMetadataQuery,
  useLandingResultsQuery,
  useMissionAssessMutation,
  useMissionCapabilitiesQuery,
  useMissionProfilesQuery,
  useOptimizeLandingMutation,
  usePlanRoverMutation,
  useRoverResultsQuery,
} from "@/hooks/useLunarisQueries";
import { useWorkspaceStore } from "@/stores/workspaceStore";

export default function MissionPlannerPage() {
  const router = useRouter();
  const { effectiveAnalysisId, effectiveDatasetId } = useActiveSession();
  const {
    missionDraft,
    updateMissionDraft,
    selectedLanderProfileId,
    setSelectedLanderProfileId,
    landingScreeningMode,
    setLandingScreeningMode,
    selectedRoverProfileId,
    setSelectedRoverProfileId,
    roverStartPx,
    roverDestPx,
    setActiveJobId,
  } = useWorkspaceStore();

  const dataset = useDatasetMetadataQuery(effectiveDatasetId);
  const profiles = useMissionProfilesQuery();
  const capabilities = useMissionCapabilitiesQuery(effectiveAnalysisId);
  const landingResults = useLandingResultsQuery(effectiveAnalysisId);
  const roverResults = useRoverResultsQuery(effectiveAnalysisId);
  const missionAssess = useMissionAssessMutation(effectiveAnalysisId);
  const optimizeLanding = useOptimizeLandingMutation(effectiveAnalysisId);
  const planRover = usePlanRoverMutation(effectiveAnalysisId);

  const allProfiles = profiles.data?.profiles ?? [];
  const landerProfiles = allProfiles.filter((p) => p.mission_kind !== "rover");
  const roverProfiles = allProfiles.filter((p) => p.mission_kind === "rover");
  const latestLanding = landingResults.data?.results?.[0] ?? null;
  const latestRover = roverResults.data?.results?.[0] ?? null;

  const heightEntry = capabilities.data?.capabilities?.entries?.["height_aware_clearance"];
  const heightSupported = Boolean(heightEntry && heightEntry.missing_inputs.length === 0);

  return (
    <AppShell
      title="Mission Planner"
      subtitle="Landing Sites, SE(2) Footprint & Rover A*"
      topBarActions={
        <Button size="xs" variant="ghost" onClick={() => router.push("/simulation")}>
          Open Simulation Lab →
        </Button>
      }
    >
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile
            label="Landing Runs"
            value={landingResults.data?.results?.length ?? 0}
            mono
            tone="cyan"
            hint={latestLanding ? `Status: ${latestLanding.status}` : "Run SE(2) optimizer below"}
          />
          <StatTile
            label="Latest Lander Profile"
            value={latestLanding?.profile_id ?? selectedLanderProfileId}
          />
          <StatTile
            label="Rover Runs"
            value={roverResults.data?.results?.length ?? 0}
            mono
            hint={latestRover ? `Status: ${latestRover.status}` : "Run A* route below"}
          />
          <StatTile
            label="3D Height Gate"
            value={heightSupported ? "Available" : "Null (2D Only)"}
            tone="amber"
          />
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Spacecraft Landing Screening (Illustrative SE(2))
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Evaluates exact Shapely body, landing-foot, and buffer polygons at 1.0 m / 15° intervals.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-xs">
                <span className="text-[var(--text-secondary)]">Lander Preset</span>
                <select
                  value={selectedLanderProfileId}
                  onChange={(e) => setSelectedLanderProfileId(e.target.value)}
                  className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs"
                >
                  {landerProfiles.map((p) => (
                    <option key={p.profile_id} value={p.profile_id}>
                      {p.display_name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs">
                <span className="text-[var(--text-secondary)]">Scientific Gate Mode</span>
                <select
                  value={landingScreeningMode}
                  onChange={(e) =>
                    setLandingScreeningMode(e.target.value as "strict_scientific" | "exploratory_mapped_only")
                  }
                  className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs"
                >
                  <option value="strict_scientific">Strict Scientific (Abstain on G1/G2)</option>
                  <option value="exploratory_mapped_only">Exploratory Mapped-Only</option>
                </select>
              </label>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                variant="primary"
                disabled={!effectiveAnalysisId || optimizeLanding.isPending}
                onClick={() =>
                  optimizeLanding.mutate(
                    {
                      profile_id: selectedLanderProfileId,
                      screening_mode: landingScreeningMode,
                    },
                    {
                      onSuccess: (res) => {
                        if (res?.job_id) setActiveJobId(res.job_id);
                      },
                    }
                  )
                }
              >
                {optimizeLanding.isPending ? "Optimizing..." : "Run Landing Optimization"}
              </Button>
              <Link href="/workspace">
                <Button variant="secondary">Inspect Overlay in 2D/3D</Button>
              </Link>
            </div>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Rover A* Route Planning
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Continuous obstacle-inflated pathfinding with blocked unknown terrain by default.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-xs">
                <span className="text-[var(--text-secondary)]">Rover Preset</span>
                <select
                  value={selectedRoverProfileId}
                  onChange={(e) => setSelectedRoverProfileId(e.target.value)}
                  className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs"
                >
                  {roverProfiles.map((p) => (
                    <option key={p.profile_id} value={p.profile_id}>
                      {p.display_name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="text-xs">
                <span className="text-[var(--text-secondary)]">Start → Destination (px)</span>
                <div className="font-mono-tech mt-2 text-[var(--text-primary)]">
                  [{roverStartPx?.join(", ") ?? "—"}] → [{roverDestPx?.join(", ") ?? "—"}]
                </div>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                variant="primary"
                disabled={!effectiveAnalysisId || !roverStartPx || !roverDestPx || planRover.isPending}
                onClick={() => {
                  if (!roverStartPx || !roverDestPx) return;
                  planRover.mutate(
                    {
                      profile_id: selectedRoverProfileId,
                      start: { px: roverStartPx[0], py: roverStartPx[1] },
                      destination: { px: roverDestPx[0], py: roverDestPx[1] },
                    },
                    {
                      onSuccess: (res) => {
                        if (res?.job_id) setActiveJobId(res.job_id);
                      },
                    }
                  );
                }}
              >
                {planRover.isPending ? "Routing..." : "Compute A* Route"}
              </Button>
            </div>
          </div>
        </div>

        <MissionCompatibilityPanel
          draft={missionDraft}
          result={(missionAssess.data as Record<string, unknown> | undefined) ?? null}
          gsdMPerPx={dataset.data?.gsd_m_per_px ?? null}
          isPending={missionAssess.isPending}
          error={missionAssess.error instanceof Error ? missionAssess.error.message : null}
          onUpdateDraft={updateMissionDraft}
          onAssess={(req) => missionAssess.mutate(req)}
        />
      </div>
    </AppShell>
  );
}
