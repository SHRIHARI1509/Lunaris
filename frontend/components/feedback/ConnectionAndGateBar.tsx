"use client";

import React from "react";
import { Activity, AlertCircle, ShieldAlert, Wifi, WifiOff } from "lucide-react";
import type { HealthResponse, ReadinessResponse } from "@/types/lunaris";

export function ConnectionAndGateBar({
  health,
  readiness,
  isError,
  onRefresh,
}: {
  health?: HealthResponse;
  readiness?: ReadinessResponse;
  isError?: boolean;
  onRefresh?: () => void;
}) {
  const connected = Boolean(health?.status === "ok") && !isError;
  const g1Passed = Boolean(readiness?.g1_detector_passed ?? health?.g1_detector_passed);
  const g2Passed = Boolean(readiness?.g2_scientific_release_passed ?? health?.g2_scientific_release_passed);

  return (
    <div className="flex flex-wrap items-center gap-2 text-[11px]">
      <button
        type="button"
        onClick={onRefresh}
        title="Verify FastAPI /ready health status"
        className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono-tech transition-colors ${
          connected
            ? "border-[#2a9d8f]/50 bg-[#2a9d8f]/15 text-[var(--status-green-text)]"
            : "border-[#d62828]/60 bg-[#d62828]/15 text-[var(--status-red-text)]"
        }`}
      >
        {connected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
        <span>{connected ? (readiness?.ready ? "API READY" : "API ONLINE") : "BACKEND OFFLINE"}</span>
      </button>

      <span
        title="Stage 02 G1 Scientific Detector Gate (EXP-C fallback provisional)"
        className="inline-flex items-center gap-1 rounded border border-[#e9c46a]/55 bg-[#e9c46a]/15 px-2 py-0.5 font-mono-tech text-[var(--status-amber-text)]"
      >
        <ShieldAlert className="h-3 w-3" />
        <span>G1: {g1Passed ? "PASSED" : "NOT_PASSED (EXP-C Provisional)"}</span>
      </span>

      <span
        title="Stage 03 G2 Scientific Release Gate"
        className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono-tech text-[var(--text-secondary)]"
      >
        {g2Passed ? <Activity className="h-3 w-3 text-[#5ad4c4]" /> : <AlertCircle className="h-3 w-3 text-[#9275ff]" />}
        <span>G2: {g2Passed ? "PASSED" : "PENDING"}</span>
      </span>
    </div>
  );
}
