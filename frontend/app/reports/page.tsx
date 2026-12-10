"use client";

import React from "react";
import { AppShell } from "@/components/shell/AppShell";
import { JobsAndExportsPanel } from "@/components/jobs/JobsAndExportsPanel";
import { useActiveSession } from "@/hooks/useActiveSession";
import {
  useCancelJobMutation,
  useCreateExportMutation,
  useExportsQuery,
  useJobEventsQuery,
  useJobStatusQuery,
} from "@/hooks/useLunarisQueries";
import { useWorkspaceStore } from "@/stores/workspaceStore";

export default function ReportsExportsPage() {
  const { effectiveAnalysisId } = useActiveSession();
  const { activeJobId, setActiveJobId } = useWorkspaceStore();

  const jobStatus = useJobStatusQuery(activeJobId);
  const jobEvents = useJobEventsQuery(activeJobId);
  const exportsData = useExportsQuery(effectiveAnalysisId);
  const cancelJob = useCancelJobMutation();
  const createExport = useCreateExportMutation(effectiveAnalysisId);

  return (
    <AppShell title="Reports & Exports" subtitle="SHA-256 Sealed Scientific & Mission Bundles">
      <div className="mx-auto max-w-5xl">
        <JobsAndExportsPanel
          analysisId={effectiveAnalysisId}
          activeJobId={activeJobId}
          jobStatus={jobStatus.data}
          jobEvents={jobEvents.data ?? []}
          exportsData={exportsData.data}
          isCreatingExport={createExport.isPending}
          exportError={createExport.error instanceof Error ? createExport.error.message : null}
          onCancelJob={(jid) => cancelJob.mutate(jid)}
          onTriggerExport={() =>
            createExport.mutate(undefined, {
              onSuccess: (res) => {
                if (res?.job_id) setActiveJobId(res.job_id);
              },
            })
          }
          onRefreshExports={() => exportsData.refetch()}
        />
      </div>
    </AppShell>
  );
}
