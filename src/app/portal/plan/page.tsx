import { HeartPulse, ClipboardList } from "lucide-react";
import { requirePatient } from "@/lib/auth";
import { getPatientProgram } from "@/lib/queries/patient-program";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ProgramView } from "@/components/portal/program-view";
import { formatDate } from "@/lib/utils";
import type { TreatmentSession } from "@/lib/supabase/database.types";

export const dynamic = "force-dynamic";

export default async function PortalPlanPage() {
  const { patient } = await requirePatient();
  const program = await getPatientProgram(patient.id);
  const supabase = createClient();

  const { data: sessions } = await supabase
    .from("treatment_sessions")
    .select(
      "id, session_date, session_number, pain_score, improvements, next_plan, patient_response"
    )
    .eq("patient_id", patient.id)
    .order("session_date", { ascending: false })
    .order("session_number", { ascending: false });
  const sessionList = (sessions as TreatmentSession[]) ?? [];
  const guidance = sessionList.find((s) => s.next_plan) ?? null;

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader
        title="My treatment plan"
        description="Your rehabilitation program and guidance from Khushboo."
      />

      {patient.diagnosis || patient.main_complaint ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <HeartPulse className="h-4 w-4 text-primary" /> Overview
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Diagnosis</p>
              <p className="text-sm">{patient.diagnosis ?? "—"}</p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Main focus</p>
              <p className="text-sm">{patient.main_complaint ?? "—"}</p>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {guidance?.next_plan ? (
        <Card>
          <CardHeader>
            <CardTitle>Latest guidance</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="rounded-lg bg-secondary/50 p-4 text-sm">{guidance.next_plan}</p>
            <p className="mt-2 text-xs text-muted-foreground">
              Recorded {formatDate(guidance.session_date)}
            </p>
          </CardContent>
        </Card>
      ) : null}

      {sessionList.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-primary" /> Session history
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {sessionList.map((s) => (
              <div key={s.id} className="rounded-lg border p-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="default">Session #{s.session_number ?? "—"}</Badge>
                    <span className="text-sm font-medium">{formatDate(s.session_date)}</span>
                  </div>
                  {s.pain_score != null ? (
                    <Badge
                      variant={s.pain_score >= 7 ? "destructive" : s.pain_score >= 4 ? "warning" : "success"}
                    >
                      Pain {s.pain_score}/10
                    </Badge>
                  ) : null}
                </div>
                <dl className="space-y-2 text-sm">
                  {s.improvements ? (
                    <div>
                      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        Improvements
                      </dt>
                      <dd className="mt-0.5">{s.improvements}</dd>
                    </div>
                  ) : null}
                  {s.patient_response ? (
                    <div>
                      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        How you responded
                      </dt>
                      <dd className="mt-0.5">{s.patient_response}</dd>
                    </div>
                  ) : null}
                  {s.next_plan ? (
                    <div>
                      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        Plan for next time
                      </dt>
                      <dd className="mt-0.5">{s.next_plan}</dd>
                    </div>
                  ) : null}
                </dl>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <ProgramView program={program} showRoutine={false} />
    </div>
  );
}
