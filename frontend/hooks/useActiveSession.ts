"use client";

import { useEffect } from "react";
import { useAnalysesQuery } from "@/hooks/useLunarisQueries";
import { useWorkspaceStore } from "@/stores/workspaceStore";

/** Resolves the active analysis & dataset consistently across all App Router pages. */
export function useActiveSession() {
  const { activeDatasetId, activeAnalysisId, setActiveDatasetId, setActiveAnalysisId } = useWorkspaceStore();
  const analyses = useAnalysesQuery();

  const resolvedAnalysis =
    analyses.data?.find((a) => a.analysis_id === activeAnalysisId) ??
    analyses.data?.find((a) => a.dataset_id === activeDatasetId) ??
    analyses.data?.[0] ??
    null;

  useEffect(() => {
    if (!activeAnalysisId && resolvedAnalysis) {
      setActiveAnalysisId(resolvedAnalysis.analysis_id);
      if (resolvedAnalysis.dataset_id && resolvedAnalysis.dataset_id !== activeDatasetId) {
        setActiveDatasetId(resolvedAnalysis.dataset_id);
      }
    }
  }, [activeAnalysisId, activeDatasetId, resolvedAnalysis, setActiveAnalysisId, setActiveDatasetId]);

  return {
    analyses: analyses.data ?? [],
    isLoadingAnalyses: analyses.isLoading,
    activeAnalysis: resolvedAnalysis,
    effectiveAnalysisId: resolvedAnalysis?.analysis_id ?? activeAnalysisId,
    effectiveDatasetId: resolvedAnalysis?.dataset_id ?? activeDatasetId,
  };
}
