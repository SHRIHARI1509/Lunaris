"use client";

import React from "react";
import { Command, Loader2, Moon, PanelRight, Sun } from "lucide-react";
import { useAnalysesQuery, useJobStatusQuery } from "@/hooks/useLunarisQueries";
import { cn } from "@/lib/utilities/cn";
import { type ExperienceLevel, useWorkspaceStore } from "@/stores/workspaceStore";

export function TopBar({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  const {
    activeDatasetId,
    activeAnalysisId,
    activeJobId,
    theme,
    toggleTheme,
    experienceLevel,
    setExperienceLevel,
    setCommandPaletteOpen,
    inspectorOpen,
    setInspectorOpen,
  } = useWorkspaceStore();

  const analyses = useAnalysesQuery();
  const jobStatus = useJobStatusQuery(activeJobId);
  const activeAnalysis = analyses.data?.find((a) => a.analysis_id === activeAnalysisId) ?? analyses.data?.[0];
  const jobRunning =
    activeJobId &&
    jobStatus.data &&
    !["COMPLETED", "FAILED", "CANCELLED"].includes(String(jobStatus.data.status).toUpperCase());

  const levels: Array<{ id: ExperienceLevel; label: string }> = [
    { id: "guided", label: "Guided" },
    { id: "professional", label: "Professional" },
    { id: "presentation", label: "Present" },
  ];

  return (
    <header className="flex h-[52px] shrink-0 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5">
      <div className="flex min-w-0 items-center gap-2.5">
        <h1 className="font-display truncate text-[15px] font-semibold text-[var(--text-primary)]">
          {title}
        </h1>
        {subtitle && (
          <>
            <span className="text-[var(--text-muted)]">/</span>
            <span className="hidden truncate text-xs text-[var(--text-secondary)] sm:inline">{subtitle}</span>
          </>
        )}
        <span className="font-mono-tech hidden shrink-0 items-center whitespace-nowrap rounded-full border border-[var(--accent-primary)]/35 bg-[var(--accent-primary)]/8 px-2.5 py-0.5 text-[11px] text-[var(--accent-primary)] md:inline-flex">
          {activeDatasetId} · {activeAnalysis?.active_revision_id ?? "rev_0000"}
        </span>
        {jobRunning && (
          <span className="font-mono-tech inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-secondary)]/40 bg-[var(--accent-secondary)]/12 px-2.5 py-0.5 text-[11px] text-[var(--accent-secondary)]">
            <Loader2 className="h-3 w-3 animate-spin" />
            {String(jobStatus.data?.status)}
          </span>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {actions}
        <div
          role="group"
          aria-label="Experience level"
          className="hidden items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5 lg:inline-flex"
        >
          {levels.map((lv) => (
            <button
              key={lv.id}
              type="button"
              onClick={() => setExperienceLevel(lv.id)}
              className={cn(
                "rounded px-2 py-1 text-[11px] font-medium transition-colors",
                experienceLevel === lv.id
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              )}
            >
              {lv.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          title="Command Palette (Ctrl+K)"
          className="font-mono-tech inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          <Command className="h-3 w-3" />
          <span className="hidden sm:inline">⌘K</span>
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
          aria-label="Toggle theme"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </button>

        <button
          type="button"
          onClick={() => setInspectorOpen(!inspectorOpen)}
          title={inspectorOpen ? "Close contextual inspector" : "Open contextual inspector"}
          aria-label="Toggle contextual inspector"
          className={cn(
            "inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors",
            inspectorOpen
              ? "border-[var(--accent-primary)]/50 bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]"
              : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          )}
        >
          <PanelRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  );
}
