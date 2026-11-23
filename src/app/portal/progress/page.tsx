import { Activity, Download } from "lucide-react";
import { requirePatient } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { PdfActions } from "@/components/shared/pdf-actions";
import { ProgressChartsLazy } from "@/components/portal/progress-charts-lazy";
import { formatDate } from "@/lib/utils";
import type { ProgressRecord, SharedReport } from "@/lib/supabase/database.types";

export const dynamic = "force-dynamic";

export default async function PortalProgressPage() {
  const { patient } = await requirePatient();
  const supabase = createClient();

  const [{ data: progress }, { data: reports }] = await Promise.all([
    supabase.from("progress_records").select("*").eq("patient_id", patient.id),
    supabase
      .from("shared_reports")
      .select("*")
      .eq("patient_id", patient.id)
      .eq("is_shared", true)
      .order("created_at", { ascending: false }),
  ]);

  const records = (progress as ProgressRecord[]) ?? [];
  const sharedReports = (reports as SharedReport[]) ?? [];

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader
        title="My progress"
        description="See how you're recovering over time."
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" /> Recovery trends
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ProgressChartsLazy records={records} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Shared reports</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {sharedReports.length === 0 ? (
            <EmptyState
              icon={Download}
              title="No reports shared yet"
              description="Reports shared with you by Khushboo will appear here."
            />
          ) : (
            sharedReports.map((r) => (
              <div key={r.id} className="flex items-center gap-3 rounded-lg border p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{r.title}</p>
                  <p className="text-xs text-muted-foreground">{formatDate(r.created_at)}</p>
                </div>
                {r.file_path ? (
                  <PdfActions
                    url={`/portal/reports/${r.id}`}
                    filename={`${r.title ? r.title.replace(/[^a-z0-9._-]+/gi, "-") : "report"}.pdf`}
                    title={r.title}
                    downloadLabel="Open"
                  />
                ) : null}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
