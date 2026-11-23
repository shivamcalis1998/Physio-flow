import Link from "next/link";
import { ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/empty-state";
import { AppointmentRow } from "@/components/admin/appointment-row";
import { NewAppointmentButton } from "@/components/admin/new-appointment-button";
import {
  startOfDay,
  endOfDay,
  addDays,
  weekDays,
  startOfWeek,
  monthMatrix,
  isSameDay,
  toDateInput,
  formatDate,
  cn,
} from "@/lib/utils";
import type { Appointment } from "@/lib/supabase/database.types";

export const dynamic = "force-dynamic";

type View = "day" | "week" | "month";
type ApptWithPatient = Appointment & {
  patient: { id: string; full_name: string } | null;
};

function parseDate(s?: string): Date {
  if (s) {
    const d = new Date(`${s}T00:00:00`);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return new Date();
}

export default async function AppointmentsPage({
  searchParams,
}: {
  searchParams: { view?: string; date?: string };
}) {
  const view = (["day", "week", "month"].includes(searchParams.view ?? "")
    ? searchParams.view
    : "week") as View;
  const anchor = parseDate(searchParams.date);

  let rangeStart: Date;
  let rangeEnd: Date;
  if (view === "day") {
    rangeStart = startOfDay(anchor);
    rangeEnd = endOfDay(anchor);
  } else if (view === "week") {
    rangeStart = startOfWeek(anchor);
    rangeEnd = endOfDay(addDays(rangeStart, 6));
  } else {
    const grid = monthMatrix(anchor);
    rangeStart = startOfDay(grid[0]);
    rangeEnd = endOfDay(grid[grid.length - 1]);
  }

  const supabase = createClient();
  const [{ data: appts }, { data: patients }] = await Promise.all([
    supabase
      .from("appointments")
      .select("*, patient:patients(id, full_name)")
      .gte("starts_at", rangeStart.toISOString())
      .lte("starts_at", rangeEnd.toISOString())
      .order("starts_at", { ascending: true }),
    supabase
      .from("patients")
      .select("id, full_name")
      .neq("treatment_status", "archived")
      .order("full_name"),
  ]);

  const list = (appts as ApptWithPatient[]) ?? [];
  const patientOptions = (patients as { id: string; full_name: string }[]) ?? [];

  const byDay = (day: Date) =>
    list.filter((a) => isSameDay(new Date(a.starts_at), day));

  // Navigation deltas
  const step = view === "day" ? 1 : view === "week" ? 7 : 30;
  const prevDate = toDateInput(addDays(anchor, -step));
  const nextDate = toDateInput(addDays(anchor, step));
  const today = toDateInput(new Date());

  const title =
    view === "day"
      ? formatDate(anchor, { weekday: "long", day: "numeric", month: "long" })
      : view === "week"
        ? `Week of ${formatDate(rangeStart, { day: "numeric", month: "short" })}`
        : formatDate(anchor, { month: "long", year: "numeric" });

  const ViewLink = ({ v, label }: { v: View; label: string }) => (
    <Button
      asChild
      variant={view === v ? "default" : "ghost"}
      size="sm"
    >
      <Link href={`/admin/appointments?view=${v}&date=${toDateInput(anchor)}`}>{label}</Link>
    </Button>
  );

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader
        title="Appointments"
        description="Day, week and month views of your schedule."
        actions={<NewAppointmentButton patients={patientOptions} />}
      />

      <Card>
        <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-1">
            <Button asChild variant="outline" size="icon" aria-label="Previous">
              <Link href={`/admin/appointments?view=${view}&date=${prevDate}`}>
                <ChevronLeft className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={`/admin/appointments?view=${view}&date=${today}`}>Today</Link>
            </Button>
            <Button asChild variant="outline" size="icon" aria-label="Next">
              <Link href={`/admin/appointments?view=${view}&date=${nextDate}`}>
                <ChevronRight className="h-4 w-4" />
              </Link>
            </Button>
            <span className="ml-3 font-display text-lg font-semibold">{title}</span>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-muted p-1">
            <ViewLink v="day" label="Day" />
            <ViewLink v="week" label="Week" />
            <ViewLink v="month" label="Month" />
          </div>
        </div>

        <CardContent className="p-4">
          {/* DAY */}
          {view === "day" ? (
            byDay(anchor).length === 0 ? (
              <EmptyState icon={CalendarDays} title="No appointments this day" />
            ) : (
              <div className="space-y-2">
                {byDay(anchor).map((a) => (
                  <AppointmentRow
                    key={a.id}
                    appointment={a}
                    patients={patientOptions}
                    patientName={a.patient?.full_name}
                    showDate={false}
                  />
                ))}
              </div>
            )
          ) : null}

          {/* WEEK */}
          {view === "week" ? (
            <div className="grid gap-3 lg:grid-cols-7">
              {weekDays(anchor).map((day) => {
                const items = byDay(day);
                const isToday = isSameDay(day, new Date());
                return (
                  <div key={day.toISOString()} className="rounded-lg border bg-card">
                    <Link
                      href={`/admin/appointments?view=day&date=${toDateInput(day)}`}
                      className={cn(
                        "flex items-center justify-between border-b px-3 py-2 text-sm font-medium hover:bg-secondary",
                        isToday && "text-primary"
                      )}
                    >
                      <span>{formatDate(day, { weekday: "short" })}</span>
                      <span className={cn("tabular-nums", isToday && "font-bold")}>
                        {day.getDate()}
                      </span>
                    </Link>
                    <div className="space-y-1 p-2">
                      {items.length === 0 ? (
                        <p className="py-3 text-center text-xs text-muted-foreground">—</p>
                      ) : (
                        items.map((a) => (
                          <Link
                            key={a.id}
                            href={a.patient ? `/admin/patients/${a.patient.id}` : "#"}
                            className="block rounded-md bg-primary/10 px-2 py-1.5 text-xs hover:bg-primary/20"
                          >
                            <span className="font-medium tabular-nums">
                              {new Date(a.starts_at).toLocaleTimeString("en-GB", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>{" "}
                            <span className="truncate">{a.patient?.full_name}</span>
                          </Link>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}

          {/* MONTH */}
          {view === "month" ? (
            <div>
              <div className="mb-1 grid grid-cols-7 gap-2 text-center text-xs font-medium text-muted-foreground">
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                  <div key={d}>{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-2">
                {monthMatrix(anchor).map((day) => {
                  const items = byDay(day);
                  const inMonth = day.getMonth() === anchor.getMonth();
                  const isToday = isSameDay(day, new Date());
                  return (
                    <Link
                      key={day.toISOString()}
                      href={`/admin/appointments?view=day&date=${toDateInput(day)}`}
                      className={cn(
                        "flex min-h-20 flex-col rounded-lg border p-2 text-left transition-colors hover:bg-secondary",
                        !inMonth && "opacity-40",
                        isToday && "border-primary"
                      )}
                    >
                      <span
                        className={cn(
                          "text-xs font-medium tabular-nums",
                          isToday && "text-primary"
                        )}
                      >
                        {day.getDate()}
                      </span>
                      {items.length > 0 ? (
                        <Badge variant="default" className="mt-auto w-fit">
                          {items.length}
                        </Badge>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
