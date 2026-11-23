import { CalendarCheck, CalendarClock, CalendarPlus } from "lucide-react";
import { requirePatient } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { AppointmentStatusBadge } from "@/components/shared/status-badge";
import { formatDate, formatTime, APPOINTMENT_TYPE_LABEL } from "@/lib/utils";
import type { Appointment } from "@/lib/supabase/database.types";

export const dynamic = "force-dynamic";

function ApptCard({ appt }: { appt: Appointment }) {
  return (
    <div className="flex items-center gap-4 rounded-lg border p-4">
      <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-lg bg-primary/10 text-primary">
        <span className="text-xs font-medium">
          {formatDate(appt.starts_at, { month: "short" })}
        </span>
        <span className="text-lg font-semibold leading-none">
          {new Date(appt.starts_at).getDate()}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-medium">{APPOINTMENT_TYPE_LABEL[appt.type]}</p>
        <p className="text-sm text-muted-foreground">
          {formatDate(appt.starts_at, { weekday: "long" })} · {formatTime(appt.starts_at)}–
          {formatTime(appt.ends_at)}
        </p>
      </div>
      <AppointmentStatusBadge status={appt.status} />
    </div>
  );
}

export default async function PortalAppointmentsPage() {
  const { patient } = await requirePatient();
  const supabase = createClient();
  const nowIso = new Date().toISOString();

  const [{ data: upcoming }, { data: past }] = await Promise.all([
    supabase
      .from("appointments")
      .select("*")
      .eq("patient_id", patient.id)
      .gte("starts_at", nowIso)
      .in("status", ["scheduled", "rescheduled"])
      .order("starts_at", { ascending: true }),
    supabase
      .from("appointments")
      .select("*")
      .eq("patient_id", patient.id)
      .lt("starts_at", nowIso)
      .order("starts_at", { ascending: false })
      .limit(20),
  ]);

  const up = (upcoming as Appointment[]) ?? [];
  const old = (past as Appointment[]) ?? [];

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader
        title="My appointments"
        description="Your upcoming and past sessions with Khushboo."
        actions={
          <Button asChild variant="outline">
            <a href="/book" target="_blank" rel="noreferrer">
              <CalendarPlus className="h-4 w-4" /> Request appointment
            </a>
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-primary" /> Upcoming
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {up.length === 0 ? (
            <EmptyState icon={CalendarCheck} title="No upcoming appointments" />
          ) : (
            up.map((a) => <ApptCard key={a.id} appt={a} />)
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Past appointments</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {old.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No past appointments.</p>
          ) : (
            old.map((a) => <ApptCard key={a.id} appt={a} />)
          )}
        </CardContent>
      </Card>
    </div>
  );
}
