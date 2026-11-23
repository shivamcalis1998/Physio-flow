import Link from "next/link";
import { FileText, ArrowRight, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { PdfActions } from "@/components/shared/pdf-actions";
import { ShareSummaryButton } from "@/components/admin/share-summary-button";
import { PeriodReportDialog } from "@/components/admin/period-report-dialog";
import { initials } from "@/lib/utils";
import type { Patient } from "@/lib/supabase/database.types";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const supabase = createClient();
  const { data: patients } = await supabase
    .from("patients")
    .select("*")
    .neq("treatment_status", "archived")
    .order("full_name");

  const list = (patients as Patient[]) ?? [];

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader
        title="Reports"
        description="Generate professional, printable PDF reports for your patients."
      />

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="md:col-span-1">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="h-4 w-4 text-primary" /> What you can generate
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>
              <strong className="text-foreground">Treatment summary</strong> — overview,
              recorded progress and full session history.
            </p>
            <p>
              <strong className="text-foreground">Exercise prescription</strong> — download
              from each plan on the patient&apos;s profile.
            </p>
            <p className="rounded-lg bg-secondary/50 p-3 text-xs">
              All values in reports come from actual recorded assessments — nothing is estimated.
            </p>
          </CardContent>
        </Card>

        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Patient reports</CardTitle>
          </CardHeader>
          <CardContent>
            {list.length === 0 ? (
              <EmptyState icon={Users} title="No patients yet" />
            ) : (
              <div className="divide-y">
                {list.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center"
                  >
                    <div className="flex min-w-0 items-center gap-3 sm:flex-1">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/12 text-xs font-semibold text-primary">
                        {initials(p.full_name)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{p.full_name}</p>
                        <p className="truncate text-xs text-muted-foreground">{p.patient_code}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pl-12 sm:pl-0">
                      <PdfActions
                        url={`/admin/patients/${p.id}/summary/pdf`}
                        filename={`summary-${p.patient_code ?? "patient"}.pdf`}
                        title={`Treatment summary — ${p.full_name}`}
                        downloadLabel="Summary"
                      />
                      <PeriodReportDialog patientId={p.id} defaultRate={p.day_rate} />
                      <ShareSummaryButton patientId={p.id} />
                      <Button asChild variant="ghost" size="sm">
                        <Link href={`/admin/patients/${p.id}`}>
                          Profile <ArrowRight className="h-4 w-4" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
