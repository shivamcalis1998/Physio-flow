import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Phone,
  Mail,
  MapPin,
  CalendarDays,
  Dumbbell,
  Activity,
  HeartPulse,
  FileText,
  CheckCircle2,
  UserPlus,
  PersonStanding,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { EmptyState } from "@/components/shared/empty-state";
import { TreatmentStatusBadge, AppointmentStatusBadge } from "@/components/shared/status-badge";
import { PatientActions } from "@/components/admin/patient-actions";
import { AddSessionDialog } from "@/components/admin/session-form";
import { SessionTimeline } from "@/components/admin/session-timeline";
import { ProgressPanelLazy } from "@/components/admin/progress-panel-lazy";
import { ProgramManager, type ProgramExerciseView } from "@/components/admin/program-manager";
import {
  PatientBodyMap,
  type AssessmentWithPoints,
} from "@/components/anatomy/patient-body-map";
import { NewAppointmentButton } from "@/components/admin/new-appointment-button";
import { AppointmentRow } from "@/components/admin/appointment-row";
import { ShareSummaryButton } from "@/components/admin/share-summary-button";
import { PeriodReportDialog } from "@/components/admin/period-report-dialog";
import { PersonAvatar } from "@/components/shared/person-avatar";
import {
  ageFromDob,
  formatDate,
  initials,
  APPOINTMENT_TYPE_LABEL,
} from "@/lib/utils";
import { whatsappLink, mapsLink } from "@/lib/contact";
import { MessageCircle } from "lucide-react";
import type {
  Patient,
  TreatmentSession,
  Appointment,
  ProgressRecord,
  Exercise,
  TreatmentProgram,
  ProgramDay,
} from "@/lib/supabase/database.types";

export const dynamic = "force-dynamic";

interface ProgramWithChildren extends TreatmentProgram {
  exercises: ProgramExerciseView[];
  days: ProgramDay[];
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-right text-sm font-medium">{value || "—"}</span>
    </div>
  );
}

export default async function PatientProfilePage({ params }: { params: { id: string } }) {
  const supabase = createClient();

  const { data: patient } = await supabase
    .from("patients")
    .select("*, profile:profiles(avatar_url)")
    .eq("id", params.id)
    .maybeSingle();

  if (!patient) notFound();
  const p = patient as Patient & { profile: { avatar_url: string | null } | null };

  const [
    { data: sessions },
    { data: appointments },
    { data: progress },
    { data: programs },
    { data: library },
    { data: bodyMapRows },
    { count: completedSessions },
  ] = await Promise.all([
    supabase
      .from("treatment_sessions")
      .select("*")
      .eq("patient_id", p.id)
      .order("session_date", { ascending: false })
      .order("session_number", { ascending: false }),
    supabase
      .from("appointments")
      .select("*")
      .eq("patient_id", p.id)
      .order("starts_at", { ascending: false }),
    supabase.from("progress_records").select("*").eq("patient_id", p.id),
    supabase
      .from("treatment_programs")
      .select(
        "*, exercises:program_exercises(*, exercise:exercise_library(id, name)), days:program_days(*)"
      )
      .eq("patient_id", p.id)
      .order("created_at", { ascending: false }),
    supabase.from("exercise_library").select("*").order("name"),
    supabase
      .from("body_map_assessments")
      .select("*, points:body_map_points(*)")
      .eq("patient_id", p.id)
      .order("assessment_date", { ascending: false }),
    supabase
      .from("treatment_sessions")
      .select("id", { count: "exact", head: true })
      .eq("patient_id", p.id),
  ]);

  const sessionList = (sessions as TreatmentSession[]) ?? [];
  const apptList = (appointments as Appointment[]) ?? [];
  const progressList = (progress as ProgressRecord[]) ?? [];
  const programList = (programs as unknown as ProgramWithChildren[]) ?? [];
  const latestProgram = programList[0] ?? null;
  const programExercises = latestProgram?.exercises ?? [];
  const programDays = latestProgram?.days ?? [];
  const lib = (library as Exercise[]) ?? [];
  const bodyMaps = (bodyMapRows as unknown as AssessmentWithPoints[]) ?? [];
  const affectedRegion = bodyMaps[0]?.points?.[0]?.region ?? null;
  const age = ageFromDob(p.date_of_birth);

  const patientOption = [{ id: p.id, full_name: p.full_name }];
  const nextAppt = apptList
    .filter((a) => a.status === "scheduled" && new Date(a.starts_at) >= new Date())
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
  const completed = completedSessions ?? 0;
  const planned = p.planned_sessions ?? 0;

  return (
    <div className="space-y-6 animate-fade-in">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/admin/patients">
          <ArrowLeft className="h-4 w-4" /> All patients
        </Link>
      </Button>

      <PageHeader
        title={p.full_name}
        description={`${p.patient_code}${p.diagnosis ? ` · ${p.diagnosis}` : ""}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {whatsappLink(p.phone, `Hi ${p.full_name.split(" ")[0]}, this is from the physiotherapy clinic.`) ? (
              <Button asChild variant="outline">
                <a
                  href={whatsappLink(p.phone, `Hi ${p.full_name.split(" ")[0]}, this is from the physiotherapy clinic.`)!}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MessageCircle className="h-4 w-4 text-success" /> WhatsApp
                </a>
              </Button>
            ) : null}
            {mapsLink(p.latitude, p.longitude, p.address) ? (
              <Button asChild variant="outline">
                <a href={mapsLink(p.latitude, p.longitude, p.address)!} target="_blank" rel="noreferrer">
                  <MapPin className="h-4 w-4 text-info" /> Map
                </a>
              </Button>
            ) : null}
            <Button asChild variant="outline">
              <Link href={`/admin/anatomy${affectedRegion ? `?region=${affectedRegion}` : ""}`}>
                <PersonStanding className="h-4 w-4 text-primary" /> Anatomy
              </Link>
            </Button>
            <NewAppointmentButton
              patients={patientOption}
              defaultPatientId={p.id}
              lockPatient
            />
            <PatientActions patient={p} redirectTo="/admin/patients" />
          </div>
        }
      />

      {/* Summary strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="flex items-center gap-4 p-5">
          <PersonAvatar name={p.full_name} avatarUrl={p.profile?.avatar_url} className="h-12 w-12 text-base" />
          <div>
            <TreatmentStatusBadge status={p.treatment_status} />
            <p className="mt-1 text-sm text-muted-foreground">
              {age != null ? `${age} yrs` : "Age n/a"}
              {p.gender ? ` · ${p.gender}` : ""}
            </p>
          </div>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Sessions</p>
          <p className="mt-1 text-2xl font-semibold">
            {completed}
            {planned ? <span className="text-base text-muted-foreground"> / {planned}</span> : null}
          </p>
          <p className="text-xs text-muted-foreground">Completed{planned ? ` of ${planned} planned` : ""}</p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Initial pain</p>
          <p className="mt-1 text-2xl font-semibold">
            {p.initial_pain_score != null ? `${p.initial_pain_score}/10` : "—"}
          </p>
          <p className="text-xs text-muted-foreground">{p.pain_location ?? "Location n/a"}</p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Next appointment</p>
          <p className="mt-1 text-base font-semibold">
            {nextAppt ? formatDate(nextAppt.starts_at) : "None scheduled"}
          </p>
          <p className="text-xs text-muted-foreground">
            {nextAppt ? APPOINTMENT_TYPE_LABEL[nextAppt.type] : "—"}
          </p>
        </Card>
      </div>

      <Tabs defaultValue="overview">
        <TabsList className="!grid w-full grid-cols-2 gap-1 !h-auto sm:!flex sm:!h-10 sm:flex-nowrap sm:overflow-x-auto [&>button]:w-full [&>button]:shrink-0 sm:[&>button]:w-auto [&>button:last-child]:col-span-2 sm:[&>button:last-child]:col-span-1">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="sessions">Sessions ({sessionList.length})</TabsTrigger>
          <TabsTrigger value="appointments">Appointments ({apptList.length})</TabsTrigger>
          <TabsTrigger value="program">
            Program{latestProgram ? ` · Day ${latestProgram.current_day}` : ""}
          </TabsTrigger>
          <TabsTrigger value="progress">Progress</TabsTrigger>
          <TabsTrigger value="bodymap">
            Body Map{bodyMaps.length ? ` (${bodyMaps.length})` : ""}
          </TabsTrigger>
        </TabsList>

        {/* Overview */}
        <TabsContent value="overview">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-primary" /> Contact
                </CardTitle>
              </CardHeader>
              <CardContent className="divide-y">
                <InfoRow
                  label="Phone"
                  value={
                    p.phone ? (
                      <a className="hover:text-primary" href={`tel:${p.phone}`}>
                        {p.phone}
                      </a>
                    ) : null
                  }
                />
                <InfoRow
                  label="Email"
                  value={
                    p.email ? (
                      <a className="hover:text-primary" href={`mailto:${p.email}`}>
                        {p.email}
                      </a>
                    ) : null
                  }
                />
                <InfoRow label="Address" value={p.address} />
                <InfoRow
                  label="Emergency"
                  value={
                    p.emergency_contact_name
                      ? `${p.emergency_contact_name} · ${p.emergency_contact_phone ?? ""}`
                      : null
                  }
                />
                <InfoRow label="Date of birth" value={p.date_of_birth ? formatDate(p.date_of_birth) : null} />
                <InfoRow label="Registered" value={formatDate(p.registration_date)} />
                <InfoRow
                  label="Portal login"
                  value={
                    p.profile_id ? (
                      <Badge variant="success">Active</Badge>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-muted-foreground">
                        <UserPlus className="h-3.5 w-3.5" /> Not invited
                      </span>
                    )
                  }
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <HeartPulse className="h-4 w-4 text-primary" /> Clinical
                </CardTitle>
              </CardHeader>
              <CardContent>
                <InfoRow label="Diagnosis" value={p.diagnosis} />
                <InfoRow label="Main complaint" value={p.main_complaint} />
                <Separator className="my-2" />
                <div className="space-y-3 pt-1 text-sm">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Medical history
                    </p>
                    <p className="mt-0.5 whitespace-pre-wrap">{p.medical_history || "—"}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Previous surgeries
                    </p>
                    <p className="mt-0.5 whitespace-pre-wrap">{p.previous_surgeries || "—"}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Previous injuries
                    </p>
                    <p className="mt-0.5 whitespace-pre-wrap">{p.previous_injuries || "—"}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Sessions */}
        <TabsContent value="sessions">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-muted-foreground">
              Chronological treatment history — newest first
            </h3>
            <AddSessionDialog
              patientId={p.id}
              library={lib}
              diagnosis={p.diagnosis}
              lastSession={sessionList[0] ?? null}
            />
          </div>
          <SessionTimeline sessions={sessionList} />
        </TabsContent>

        {/* Appointments */}
        <TabsContent value="appointments">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-muted-foreground">All appointments</h3>
            <NewAppointmentButton
              patients={patientOption}
              defaultPatientId={p.id}
              lockPatient
              label="Add"
              variant="outline"
            />
          </div>
          {apptList.length === 0 ? (
            <EmptyState icon={CalendarDays} title="No appointments yet" />
          ) : (
            <div className="space-y-2">
              {apptList.map((a) => (
                <AppointmentRow
                  key={a.id}
                  appointment={a}
                  patients={patientOption}
                  showDate
                />
              ))}
            </div>
          )}
        </TabsContent>

        {/* Exercise plans */}
        <TabsContent value="program">
          <ProgramManager
            patientId={p.id}
            program={latestProgram}
            exercises={programExercises}
            days={programDays}
            library={lib}
          />
        </TabsContent>

        {/* Progress */}
        <TabsContent value="progress">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-primary" /> Recovery tracking
              </CardTitle>
              <div className="flex gap-2">
                <PeriodReportDialog patientId={p.id} defaultRate={p.day_rate} />
                <ShareSummaryButton patientId={p.id} />
              </div>
            </CardHeader>
            <CardContent>
              <ProgressPanelLazy patientId={p.id} records={progressList} />
            </CardContent>
          </Card>
        </TabsContent>

        {/* Body Map */}
        <TabsContent value="bodymap">
          <PatientBodyMap patientId={p.id} assessments={bodyMaps} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
