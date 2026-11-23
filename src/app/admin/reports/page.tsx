import Link from "next/link";
import { FileText, ArrowRight, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { PdfActions } from "@/components/shared/pdf-actions";
import { PeriodFilter } from "@/components/admin/period-filter";
import { ShareSummaryButton } from "@/components/admin/share-summary-button";
import { PeriodReportDialog } from "@/components/admin/period-report-dialog";
import { initials } from "@/lib/utils";
import type { Patient } from "@/lib/supabase/database.types";

export const dynamic = "force-dynamic";

function periodRange(period: string): { from: string; to: string } | null {
  const now = new Date();
  const toStr = now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  if (period === "all") return null;
  if (period === "week") {
    const s = new Date(now);
    s.setDate(now.getDate() - 6);
    return { from: s.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), to: toStr };
  }
  // month: from the 1st of the current month
  const s = new Date(now.getFullYear(), now.getMonth(), 1);
  return { from: s.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), to: toStr };
}

interface SessionCountRow {
  patientId: string;
  name: string;
  code: string | null;
  completed: number;
  skipped: number;
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams?: { period?: string };
}) {
  const supabase = createClient();
  const period = searchParams?.period ?? "month";
  const range = periodRange(period);

  let dayQuery = supabase
    .from("program_days")
    .select(
      "status, performed_on, program:treatment_programs(patient_id, patient:patients(full_name, patient_code))"
    );
  if (range) dayQuery = dayQuery.gte("performed_on", range.from).lte("performed_on", range.to);

  const [{ data: patients }, { data: dayRows }] = await Promise.all([
    supabase
      .from("patients")
      .select("*")
      .neq("treatment_status", "archived")
      .order("full_name"),
    dayQuery,
  ]);

  const list = (patients as Patient[]) ?? [];

  // Aggregate completed/skipped sessions per patient for the chosen period.
  const byPatient = new Map<string, SessionCountRow>();
  for (const r of (dayRows as unknown as Array<{
    status: string;
    program: { patient_id: string; patient: { full_name: string; patient_code: string | null } | null } | null;
  }>) ?? []) {
    const prog = r.program;
    if (!prog?.patient_id || !prog.patient) continue;
    const row =
      byPatient.get(prog.patient_id) ?? {
        patientId: prog.patient_id,
        name: prog.patient.full_name,
        code: prog.patient.patient_code,
        completed: 0,
        skipped: 0,
      };
    if (r.status === "completed") row.completed += 1;
    else if (r.status === "skipped") row.skipped += 1;
    byPatient.set(prog.patient_id, row);
  }
  const sessionRows = Array.from(byPatient.values()).sort((a, b) => b.completed - a.completed);
  const totalCompleted = sessionRows.reduce((s, r) => s + r.completed, 0);

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader
        title="Reports"
        description="Generate professional, printable PDF reports for your patients."
      />

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:space-y-0">
          <CardTitle className="text-base">
            Sessions completed{" "}
            <span className="text-sm font-normal text-muted-foreground">
              · {totalCompleted} total
            </span>
          </CardTitle>
          <PeriodFilter />
        </CardHeader>
        <CardContent>
          {sessionRows.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">
              No sessions logged in this period.
            </p>
          ) : (
            <div className="divide-y">
              {sessionRows.map((r) => (
                <div key={r.patientId} className="flex items-center gap-3 py-2.5">
                  <Link
                    href={`/admin/patients/${r.patientId}`}
                    className="min-w-0 flex-1 truncate text-sm font-medium hover:text-primary"
                  >
                    {r.name}
                    <span className="ml-2 font-mono text-xs text-muted-foreground">{r.code}</span>
                  </Link>
                  <span className="text-sm font-semibold text-success">{r.completed} done</span>
                  {r.skipped > 0 ? (
                    <span className="text-xs text-muted-foreground">{r.skipped} skipped</span>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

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
