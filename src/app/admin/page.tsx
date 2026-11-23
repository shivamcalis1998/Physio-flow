import Link from "next/link";
import {
  Users,
  UserCheck,
  UserPlus,
  CalendarDays,
  CheckCircle2,
  Clock,
  XCircle,
  BellRing,
  AlertTriangle,
  ArrowRight,
  CalendarPlus,
  ClipboardList,
} from "lucide-react";
import { getDashboardData } from "@/lib/queries/dashboard";
import { getAnalytics } from "@/lib/queries/analytics";
import { AnalyticsSection } from "@/components/admin/analytics-section";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/empty-state";
import { AppointmentStatusBadge } from "@/components/shared/status-badge";
import { AddPatientButton } from "@/components/admin/add-patient-button";
import { formatTime, formatDate, APPOINTMENT_TYPE_LABEL, initials } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AdminDashboard() {
  const [{ stats, todaysTimeline, upcoming, followUps, recentPatients }, analytics] =
    await Promise.all([getDashboardData(), getAnalytics()]);

  const today = formatDate(new Date(), { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="space-y-8 animate-fade-in">
      <PageHeader
        title="Dashboard"
        description={`Good to see you, Khushboo. Here's your practice at a glance — ${today}.`}
        actions={
          <div className="flex gap-2">
            <Button asChild variant="outline">
              <Link href="/admin/appointments">
                <CalendarPlus className="h-4 w-4" /> New appointment
              </Link>
            </Button>
            <AddPatientButton />
          </div>
        }
      />

      {/* KPI grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total patients" value={stats.totalPatients} icon={Users} tone="primary" />
        <StatCard label="Active patients" value={stats.activePatients} icon={UserCheck} tone="success" />
        <StatCard label="New (30 days)" value={stats.newPatients} icon={UserPlus} tone="info" />
        <StatCard label="Today's appointments" value={stats.todaysAppointments} icon={CalendarDays} tone="primary" />
        <StatCard label="Completed today" value={stats.completedToday} icon={CheckCircle2} tone="success" />
        <StatCard label="Pending today" value={stats.pendingToday} icon={Clock} tone="warning" />
        <StatCard label="Missed (7 days)" value={stats.missedThisWeek} icon={XCircle} tone="destructive" />
        <StatCard label="Follow-ups due" value={stats.followUpsDue} icon={BellRing} tone="warning" />
      </div>

      {/* Practice analytics */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold">Practice analytics</h2>
          <Badge variant={analytics.completionRate >= 70 ? "success" : "warning"}>
            {analytics.completionRate}% attendance (30 days)
          </Badge>
        </div>
        <AnalyticsSection data={analytics} />
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Today's timeline */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Today&apos;s schedule</CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/planner">
                Daily planner <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {todaysTimeline.length === 0 ? (
              <EmptyState
                icon={CalendarDays}
                title="No appointments today"
                description="Enjoy the quieter day, or schedule a new session."
              />
            ) : (
              <ol className="relative space-y-1">
                {todaysTimeline.map((appt) => (
                  <li key={appt.id}>
                    <Link
                      href={appt.patient ? `/admin/patients/${appt.patient.id}` : "#"}
                      className="flex items-center gap-4 rounded-lg px-3 py-3 transition-colors hover:bg-secondary"
                    >
                      <div className="w-16 shrink-0 text-sm font-medium tabular-nums text-muted-foreground">
                        {formatTime(appt.starts_at)}
                      </div>
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/12 text-xs font-semibold text-primary">
                        {initials(appt.patient?.full_name)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {appt.patient?.full_name ?? "Unknown patient"}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {APPOINTMENT_TYPE_LABEL[appt.type]} · {appt.patient?.patient_code}
                        </p>
                      </div>
                      <AppointmentStatusBadge status={appt.status} />
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>

        {/* Follow-ups + attention */}
        <div className="space-y-6">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="flex items-center gap-2">
                <BellRing className="h-4 w-4 text-warning" /> Follow-up reminders
              </CardTitle>
              {stats.needsAttention > 0 ? (
                <Badge variant="warning">{stats.needsAttention} need attention</Badge>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-2">
              {followUps.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No pending reminders. You&apos;re all caught up.
                </p>
              ) : (
                followUps.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-start gap-3 rounded-lg border bg-card p-3"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{r.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {r.due_at ? `Due ${formatDate(r.due_at)}` : "No due date"}
                      </p>
                    </div>
                  </div>
                ))
              )}
              <Button asChild variant="ghost" size="sm" className="w-full">
                <Link href="/admin/reminders">View all reminders</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Upcoming */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Upcoming appointments</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {upcoming.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Nothing scheduled beyond today yet.
              </p>
            ) : (
              upcoming.map((appt) => (
                <div
                  key={appt.id}
                  className="flex items-center gap-4 rounded-lg border p-3"
                >
                  <ClipboardList className="h-4 w-4 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{appt.patient?.full_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(appt.starts_at)} · {formatTime(appt.starts_at)}
                    </p>
                  </div>
                  <Badge variant="muted">{APPOINTMENT_TYPE_LABEL[appt.type]}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Recent patients */}
        <Card>
          <CardHeader>
            <CardTitle>Recent patients</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            {recentPatients.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No patients yet"
                description="Add your first patient to get started."
                action={<AddPatientButton />}
              />
            ) : (
              recentPatients.map((p) => (
                <Link
                  key={p.id}
                  href={`/admin/patients/${p.id}`}
                  className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-secondary"
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/12 text-xs font-semibold text-primary">
                    {initials(p.full_name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{p.full_name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {p.patient_code} · {formatDate(p.registration_date)}
                    </p>
                  </div>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
