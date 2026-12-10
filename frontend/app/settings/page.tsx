"use client";

import React from "react";
import { AppShell } from "@/components/shell/AppShell";
import { Button, MetricRow, StatTile } from "@/components/ui/Primitives";
import { useHealthQuery, useModelsQuery, useReadinessQuery } from "@/hooks/useLunarisQueries";
import { type ExperienceLevel, type ReducedMotionPref, useWorkspaceStore } from "@/stores/workspaceStore";

export default function SettingsPage() {
  const {
    theme,
    setTheme,
    experienceLevel,
    setExperienceLevel,
    reducedMotionPref,
    setReducedMotionPref,
    resetWorkspacePreferences,
  } = useWorkspaceStore();

  const health = useHealthQuery();
  const readiness = useReadinessQuery();
  const models = useModelsQuery();

  return (
    <AppShell title="Settings" subtitle="Appearance, Preferences & System Provenance">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <StatTile label="Theme" value={theme === "dark" ? "Obsidian Dark" : "Precision Light"} />
          <StatTile label="Experience Level" value={experienceLevel} tone="cyan" />
          <StatTile
            label="Backend Status"
            value={health.data?.status === "ok" || health.data?.status === "healthy" ? "Operational" : "Checking"}
            tone="green"
          />
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Interface & Accessibility Preferences
            </h2>
            <label className="block text-xs">
              <span className="text-[var(--text-secondary)]">Color Theme</span>
              <select
                value={theme}
                onChange={(e) => setTheme(e.target.value as "dark" | "light")}
                className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs"
              >
                <option value="dark">Obsidian Dark (#080A0F)</option>
                <option value="light">Precision Light (#F5F7FA)</option>
              </select>
            </label>
            <label className="block text-xs">
              <span className="text-[var(--text-secondary)]">Experience Level</span>
              <select
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value as ExperienceLevel)}
                className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs"
              >
                <option value="guided">Guided (First-time / Judges)</option>
                <option value="professional">Professional (Full Controls)</option>
                <option value="presentation">Presentation (Full-Bleed Finals)</option>
              </select>
            </label>
            <label className="block text-xs">
              <span className="text-[var(--text-secondary)]">Reduced Motion</span>
              <select
                value={reducedMotionPref}
                onChange={(e) => setReducedMotionPref(e.target.value as ReducedMotionPref)}
                className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs"
              >
                <option value="system">System Preference</option>
                <option value="reduce">Always Reduce Motion</option>
                <option value="normal">Full Motion</option>
              </select>
            </label>
            <Button variant="secondary" onClick={resetWorkspacePreferences}>
              Reset Interface Preferences
            </Button>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h2 className="mb-3 font-display text-sm font-semibold text-[var(--text-primary)]">
              Local Scientific Environment (Read-Only)
            </h2>
            <MetricRow label="Lunar Reference Frame" value="IAU_2015:30100 (R = 1,737,400 m)" />
            <MetricRow label="Active Detector" value={models.data?.[0]?.model_id ?? "lunaris-v3-exp-c-yolo26s-seg"} />
            <MetricRow
              label="Gate G1 Status"
              value={readiness.data?.g1_detector_passed ? "PASSED" : "NOT_PASSED (Provisional)"}
            />
            <MetricRow
              label="Gate G2 Status"
              value={readiness.data?.g2_scientific_release_passed ? "PASSED" : "PENDING"}
            />
            <MetricRow label="Offline Network Mode" value="Localhost Only (Zero External Requests)" />
          </div>
        </div>
      </div>
    </AppShell>
  );
}
