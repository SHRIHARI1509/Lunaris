"use client";

import React from "react";
import Link from "next/link";
import { AppShell } from "@/components/shell/AppShell";
import { HumanVerificationPanel } from "@/components/reviews/HumanVerificationPanel";
import { Button } from "@/components/ui/Primitives";
import { useActiveSession } from "@/hooks/useActiveSession";
import {
  useAnalysisDetailQuery,
  useBoulderSpatialQuery,
  useRestoreRevisionMutation,
  useRevisionsQuery,
  useSubmitReviewMutation,
} from "@/hooks/useLunarisQueries";
import { useWorkspaceStore } from "@/stores/workspaceStore";

export default function VerificationStudioPage() {
  const { effectiveAnalysisId, activeAnalysis } = useActiveSession();
  const {
    boulderFilters,
    selectedBoulderId,
    polygonDraft,
    startPolygonDraft,
    undoPolygonEdit,
    redoPolygonEdit,
    cancelPolygonDraft,
  } = useWorkspaceStore();

  const detail = useAnalysisDetailQuery(effectiveAnalysisId);
  const spatial = useBoulderSpatialQuery(effectiveAnalysisId, boulderFilters);
  const revisions = useRevisionsQuery(effectiveAnalysisId);
  const submitReview = useSubmitReviewMutation(effectiveAnalysisId);
  const restoreRevision = useRestoreRevisionMutation(effectiveAnalysisId);

  const activeRevisionId =
    detail.data?.active_revision_id ?? activeAnalysis?.active_revision_id ?? "rev_0000_ai_baseline";

  return (
    <AppShell
      title="Verification Studio"
      subtitle="Human Adjudication & Immutable Revisions"
      topBarActions={
        <Link href="/workspace">
          <Button size="xs" variant="secondary">
            Open Canvas Polygon Editor →
          </Button>
        </Link>
      }
    >
      <div className="mx-auto max-w-5xl">
        <HumanVerificationPanel
          analysisId={effectiveAnalysisId}
          activeRevisionId={activeRevisionId}
          isDemonstration={Boolean(detail.data?.is_demonstration)}
          selectedBoulderId={selectedBoulderId}
          boulderFeatures={spatial.data?.features ?? []}
          revisions={revisions.data ?? []}
          polygonDraft={polygonDraft}
          isSubmitting={submitReview.isPending}
          isRestoring={restoreRevision.isPending}
          submitError={submitReview.error instanceof Error ? submitReview.error.message : null}
          onStartPolygonDraft={startPolygonDraft}
          onUndoPolygon={undoPolygonEdit}
          onRedoPolygon={redoPolygonEdit}
          onCancelDraft={cancelPolygonDraft}
          onSubmitReview={(payload) =>
            submitReview.mutate({
              expected_parent_revision_id: activeRevisionId,
              is_demonstration_only: payload.isDemoOnly,
              summary_reason: payload.reason,
              actions: [
                {
                  action: payload.action,
                  target_boulder_id: payload.targetBoulderId ?? undefined,
                  polygon_px: payload.polygonPx ?? undefined,
                  reason: payload.reason,
                  notes: payload.notes,
                },
              ],
            })
          }
          onRestoreRevision={(revId) =>
            restoreRevision.mutate({
              revisionId: revId,
              body: {
                expected_parent_revision_id: activeRevisionId,
                reason: "Restore baseline/previous revision from Verification Studio",
              },
            })
          }
          onRefreshRevisions={() => revisions.refetch()}
          extractSelectedPolygonPx={() => []}
        />
      </div>
    </AppShell>
  );
}
