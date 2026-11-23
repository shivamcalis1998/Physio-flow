import Link from "next/link";
import { ChevronLeft, ChevronRight, Phone, ClipboardList, ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { AppointmentStatusBadge } from "@/components/shared/status-badge";
import { AddSessionDialog } from "@/components/admin/session-form";
import { ScheduleDayDialog } from "@/components/admin/schedule-day-dialog";
import {
  startOfDay,
  endOfDay,
  addDays,
  toDateInput,
  formatDate,
  formatTime,
  initials,
  APPOINTMENT_TYPE_LABEL,
} from "@/lib/utils";
import type { Appointment, Patient, TreatmentSession, Exercise } from "@/lib/supabase/database.types";

export const dynamic = "force-dynamic";

type ApptWithPatient = Appointment & { patient: Patient | null };

function parseDate(s?: string): Date {
  if (s) {
    const d = new Date(`${s}T00:00:00`);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return new Date();
}

export default async function PlannerPage({
  searchParams,
}: {
  searchParams: { date?: string };
}) {
  const day = parseDate(searchParams.date);
  const supabase = createClient();

  const { data: appts } = await supabase
    .from("appointments")
    .select("*, patient:patients(*)")
    .gte("starts_at", startOfDay(day).toISOString())
    .lte("starts_at", endOfDay(day).toISOString())
    .order("starts_at", { ascending: true });

  const [{ data: library }, { data: allPatients }] = await Promise.all([
    supabase.from("exercise_library").select("*").order("name"),
    supabase
      .from("patients")
      .select("id, full_name")
      .neq("treatment_status", "archived")
      .order("full_name"),
  ]);
  const lib = (library as Exercise[]) ?? [];
  const patientOptions = (allPatients as { id: string; full_name: string }[]) ?? [];

  // Accepted skips from today onward — used to disable those patients in the
  // "Schedule day" picker on their skipped dates.
  const todayStr = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const { data: skipRows } = await supabase
    .from("program_days")
    .select("performed_on, program:treatment_programs(patient_id)")
    .eq("status", "skipped")
    .gte("performed_on", todayStr);
  const skips = (
    (skipRows as unknown as Array<{ performed_on: string; program: { patient_id: string } | null }>) ?? []
  )
    .filter((r) => r.program?.patient_id)
    .map((r) => ({ patientId: r.program!.patient_id, date: r.performed_on }));

  // Patients with an accepted skip on the day being viewed → hide them from the
  // planner entirely (they are off that day, regardless of any old appointment).
  const viewedDateStr = toDateInput(day);
  const skippedViewed = new Set(
    skips.filter((s) => s.date === viewedDateStr).map((s) => s.patientId)
  );

  const allAppts = (appts as ApptWithPatient[]) ?? [];
  const list = allAppts.filter((a) => !(a.patient?.id && skippedViewed.has(a.patient.id)));
  const patientIds = Array.from(new Set(list.map((a) => a.patient?.id).filter(Boolean))) as string[];

  // Latest previous session per patient (for the pre-session summary).
  const lastSessionByPatient = new Map<string, TreatmentSession>();
  if (patientIds.length) {
    const { data: sessions } = await supabase
      .from("treatment_sessions")
      .select("*")
      .in("patient_id", patientIds)
      .order("session_date", { ascending: false })
      .order("session_number", { ascending: false });
    for (const s of (sessions as TreatmentSession[]) ?? []) {
      if (!lastSessionByPatient.has(s.patient_id)) lastSessionByPatient.set(s.patient_id, s);
    }
  }

  const prev = toDateInput(addDays(day, -1));
  const next = toDateInput(addDays(day, 1));
  const today = toDateInput(new Date());

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader
        title="Daily planner"
        description="Everything you need for each patient you're seeing."
        actions={
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1">
              <Button asChild variant="outline" size="icon" aria-label="Previous day">
                <Link href={`/admin/planner?date=${prev}`}>
                  <ChevronLeft className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href={`/admin/planner?date=${today}`}>Today</Link>
              </Button>
              <Button asChild variant="outline" size="icon" aria-label="Next day">
                <Link href={`/admin/planner?date=${next}`}>
                  <ChevronRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
            <ScheduleDayDialog patients={patientOptions} defaultDate={toDateInput(day)} skips={skips} />
          </div>
        }
      />

      <p className="font-display text-lg font-semibold">
        {formatDate(day, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
      </p>

      {list.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No patients scheduled"
          description="Nothing on the books for this day."
        />
      ) : (
        <div className="space-y-4">
          {list.map((a) => {
            const pt = a.patient;
            const last = pt ? lastSessionByPatient.get(pt.id) : undefined;
            return (
              <Card key={a.id}>
                <CardContent className="p-5">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="flex items-start gap-4">
                      <div className="w-16 shrink-0 text-center">
                        <p className="text-lg font-semibold tabular-nums">
                          {formatTime(a.starts_at)}
                        </p>
                        <AppointmentStatusBadge status={a.status} />
                      </div>
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/12 text-sm font-semibold text-primary">
                        {initials(pt?.full_name)}
                      </div>
                      <div className="min-w-0">
                        <Link
                          href={pt ? `/admin/patients/${pt.id}` : "#"}
                          className="font-medium hover:text-primary"
                        >
                          {pt?.full_name ?? "Unknown"}
                        </Link>
                        <p className="text-sm text-muted-foreground">
                          {APPOINTMENT_TYPE_LABEL[a.type]}
                          {pt?.diagnosis ? ` · ${pt.diagnosis}` : ""}
                        </p>
                        {pt?.phone ? (
                          <a
                            href={`tel:${pt.phone}`}
                            className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary"
                          >
                            <Phone className="h-3 w-3" /> {pt.phone}
                          </a>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 lg:shrink-0">
                      {pt ? (
                        <AddSessionDialog
                          patientId={pt.id}
                          library={lib}
                          diagnosis={pt.diagnosis}
                          lastSession={lastSessionByPatient.get(pt.id) ?? null}
                        />
                      ) : null}
                      <Button asChild variant="ghost" size="sm">
                        <Link href={pt ? `/admin/patients/${pt.id}` : "#"}>
                          Profile <ArrowRight className="h-4 w-4" />
                        </Link>
                      </Button>
                    </div>
                  </div>

                  {last ? (
                    <div className="mt-4 rounded-lg bg-secondary/50 p-3 text-sm">
                      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Previous session ({formatDate(last.session_date)})
                      </p>
                      <p className="line-clamp-2 text-muted-foreground">
                        {last.next_plan || last.objective || last.subjective || "No summary recorded."}
                      </p>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
