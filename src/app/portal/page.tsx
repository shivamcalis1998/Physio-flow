import Link from "next/link";
import {
  CalendarCheck,
  Dumbbell,
  Activity,
  ArrowRight,
  HeartPulse,
  Bell,
  CheckCircle2,
} from "lucide-react";
import { requirePatient } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getPatientProgram } from "@/lib/queries/patient-program";
import { StatCard } from "@/components/shared/stat-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { RequestNewProgramButton } from "@/components/portal/request-new-program-button";
import { formatDate, formatTime, APPOINTMENT_TYPE_LABEL } from "@/lib/utils";
import type { Appointment, NotificationRow } from "@/lib/supabase/database.types";

export const dynamic = "force-dynamic";

export default async function PortalDashboard() {
  const { userId, patient } = await requirePatient();
  const supabase = createClient();

  const [{ data: nextAppt }, { data: notifications }, program] = await Promise.all([
    supabase
      .from("appointments")
      .select("*")
      .eq("patient_id", patient.id)
      .eq("status", "scheduled")
      .gte("starts_at", new Date().toISOString())
      .order("starts_at", { ascending: true })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("notifications")
      .select("*")
      .eq("recipient_id", userId)
      .order("created_at", { ascending: false })
      .limit(4),
    getPatientProgram(patient.id),
  ]);

  const appt = nextAppt as Appointment | null;
  const notifs = (notifications as NotificationRow[]) ?? [];
  const firstName = patient.full_name.split(" ")[0];

  const activeProgram = program && program.status === "active" ? program : null;
  const completedDays = program?.days.filter((d) => d.status === "completed").length ?? 0;

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Welcome banner */}
      <div className="overflow-hidden rounded-2xl bg-primary p-6 text-primary-foreground sm:p-8">
        <p className="text-sm opacity-80">Welcome back</p>
        <h1 className="mt-1 font-display text-3xl font-semibold">Hello, {firstName} 👋</h1>
        <p className="mt-2 max-w-lg text-sm opacity-90">
          {activeProgram
            ? `You're on Day ${activeProgram.current_day} of your program.`
            : program?.status === "completed"
              ? "Your program is complete — well done! Request a new one anytime."
              : "Your program will appear here once the clinic sets it up."}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Program"
          value={activeProgram ? `Day ${activeProgram.current_day}` : program?.status === "completed" ? "Done" : "—"}
          icon={Dumbbell}
          tone="primary"
          hint={activeProgram ? `${completedDays} days completed` : program?.status ?? "Not started"}
        />
        <StatCard
          label="Daily exercises"
          value={program?.exercises.length ?? 0}
          icon={Activity}
          tone="info"
          hint="In your routine"
        />
        <StatCard
          label="Next visit"
          value={appt ? formatDate(appt.starts_at, { day: "numeric", month: "short" }) : "—"}
          icon={CalendarCheck}
          tone="success"
          hint={appt ? `${APPOINTMENT_TYPE_LABEL[appt.type]} · ${formatTime(appt.starts_at)}` : "None scheduled"}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="flex items-center gap-2">
              <Dumbbell className="h-4 w-4 text-primary" /> Your program
            </CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link href="/portal/exercises">
                Open <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {!program ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No program yet. It will appear here once the clinic accepts your request.
              </p>
            ) : program.exercises.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Your exercises will be added soon.
              </p>
            ) : (
              program.exercises.slice(0, 5).map((it) => (
                <div key={it.id} className="flex items-center gap-3 rounded-lg border p-3 text-sm">
                  <Dumbbell className="h-4 w-4 text-primary" />
                  <span className="flex-1 font-medium">{it.exercise?.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {[it.sets && `${it.sets}×`, it.reps].filter(Boolean).join(" ")}
                  </span>
                </div>
              ))
            )}
            {program?.status === "completed" ? (
              <div className="pt-2">
                <RequestNewProgramButton variant="outline" />
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-primary" /> Notifications
            </CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link href="/portal/notifications">All</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {notifs.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">You&apos;re all caught up.</p>
            ) : (
              notifs.map((n) => (
                <div key={n.id} className="rounded-lg border p-3">
                  <div className="flex items-center gap-2">
                    {!n.read_at ? <span className="h-2 w-2 shrink-0 rounded-full bg-primary" /> : null}
                    <p className="text-sm font-medium">{n.title}</p>
                  </div>
                  {n.body ? <p className="mt-0.5 text-xs text-muted-foreground">{n.body}</p> : null}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Day history strip */}
      {program && program.days.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CheckCircle2 className="h-4 w-4 text-success" /> Your progress so far
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {program.days.map((d) => (
                <Badge key={d.id} variant={d.status === "completed" ? "success" : "muted"}>
                  Day {d.day_number} · {d.status}
                </Badge>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Button asChild variant="outline" className="h-auto justify-start gap-3 p-4">
          <Link href="/portal/exercises">
            <Dumbbell className="h-5 w-5 text-primary" /> My exercises
          </Link>
        </Button>
        <Button asChild variant="outline" className="h-auto justify-start gap-3 p-4">
          <Link href="/portal/appointments">
            <CalendarCheck className="h-5 w-5 text-primary" /> Appointments
          </Link>
        </Button>
        <Button asChild variant="outline" className="h-auto justify-start gap-3 p-4">
          <Link href="/portal/progress">
            <Activity className="h-5 w-5 text-primary" /> My progress
          </Link>
        </Button>
        <Button asChild variant="outline" className="h-auto justify-start gap-3 p-4">
          <Link href="/portal/plan">
            <HeartPulse className="h-5 w-5 text-primary" /> Treatment plan
          </Link>
        </Button>
      </div>
    </div>
  );
}
