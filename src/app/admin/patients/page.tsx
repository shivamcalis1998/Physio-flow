import Link from "next/link";
import { Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shared/page-header";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/empty-state";
import { TreatmentStatusBadge } from "@/components/shared/status-badge";
import { PatientFilters } from "@/components/admin/patient-filters";
import { PeriodFilter } from "@/components/admin/period-filter";
import { PatientActions } from "@/components/admin/patient-actions";
import { AddPatientButton } from "@/components/admin/add-patient-button";
import { PersonAvatar } from "@/components/shared/person-avatar";
import { ageFromDob, formatDate } from "@/lib/utils";
import type { Patient } from "@/lib/supabase/database.types";

type PatientRow = Patient & { profile: { avatar_url: string | null } | null };

export const dynamic = "force-dynamic";

interface SearchParams {
  q?: string;
  status?: string;
  diagnosis?: string;
  period?: string;
}

function periodRange(period: string): { from: string; to: string } | null {
  const now = new Date();
  const toStr = now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  if (period === "all") return null;
  if (period === "week") {
    const s = new Date(now);
    s.setDate(now.getDate() - 6);
    return { from: s.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), to: toStr };
  }
  const s = new Date(now.getFullYear(), now.getMonth(), 1);
  return { from: s.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), to: toStr };
}

export default async function PatientsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const supabase = createClient();
  const period = searchParams.period ?? "month";
  const range = periodRange(period);

  let query = supabase
    .from("patients")
    .select("*, profile:profiles(avatar_url)")
    .order("created_at", { ascending: false });

  if (searchParams.status && searchParams.status !== "all") {
    query = query.eq("treatment_status", searchParams.status);
  } else {
    query = query.neq("treatment_status", "archived");
  }
  if (searchParams.diagnosis && searchParams.diagnosis !== "all") {
    query = query.eq("diagnosis", searchParams.diagnosis);
  }
  if (searchParams.q) {
    const like = `%${searchParams.q}%`;
    query = query.or(
      `full_name.ilike.${like},patient_code.ilike.${like},phone.ilike.${like},email.ilike.${like}`
    );
  }

  const { data: patients } = await query.limit(200);

  // Distinct diagnoses for the filter dropdown
  const { data: diagRows } = await supabase
    .from("patients")
    .select("diagnosis")
    .not("diagnosis", "is", null)
    .neq("treatment_status", "archived");
  const diagnoses = Array.from(
    new Set((diagRows ?? []).map((r) => r.diagnosis).filter(Boolean) as string[])
  ).sort();

  const list = (patients as PatientRow[]) ?? [];
  const patientIds = list.map((p) => p.id);

  // Active program (for quick-mark) + completed-session counts for the period.
  const activeProgram = new Map<string, { id: string; current_day: number }>();
  const completedByPatient = new Map<string, number>();
  if (patientIds.length) {
    const [{ data: progs }, { data: dayRows }] = await Promise.all([
      supabase
        .from("treatment_programs")
        .select("id, patient_id, current_day")
        .in("patient_id", patientIds)
        .eq("status", "active"),
      (() => {
        let dq = supabase
          .from("program_days")
          .select("status, program:treatment_programs(patient_id)");
        if (range) dq = dq.gte("performed_on", range.from).lte("performed_on", range.to);
        return dq;
      })(),
    ]);
    for (const pr of (progs as { id: string; patient_id: string; current_day: number }[]) ?? []) {
      activeProgram.set(pr.patient_id, { id: pr.id, current_day: pr.current_day });
    }
    for (const r of (dayRows as unknown as Array<{
      status: string;
      program: { patient_id: string } | null;
    }>) ?? []) {
      const pid = r.program?.patient_id;
      if (pid && r.status === "completed") {
        completedByPatient.set(pid, (completedByPatient.get(pid) ?? 0) + 1);
      }
    }
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader
        title="Patients"
        description="Everyone in your care, searchable and filterable."
        actions={<AddPatientButton />}
      />

      <Card className="space-y-3 p-4">
        <PatientFilters diagnoses={diagnoses} />
        <div className="flex flex-wrap items-center gap-2 border-t pt-3">
          <span className="text-xs font-medium text-muted-foreground">Sessions in:</span>
          <PeriodFilter />
        </div>
      </Card>

      {list.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No patients match"
          description="Try adjusting your search or filters, or add a new patient."
          action={<AddPatientButton />}
        />
      ) : (
        <>
          {/* Mobile: card list (no horizontal scroll) */}
          <div className="space-y-2 md:hidden">
            {list.map((p) => (
              <Card key={p.id} className="p-3">
                <div className="flex items-center gap-3">
                  <Link
                    href={`/admin/patients/${p.id}`}
                    className="flex min-w-0 flex-1 items-center gap-3 font-medium hover:text-primary"
                  >
                    <PersonAvatar name={p.full_name} avatarUrl={p.profile?.avatar_url} />
                    <div className="min-w-0">
                      <p className="truncate">{p.full_name}</p>
                      <p className="truncate text-xs font-normal text-muted-foreground">
                        <span className="font-mono">{p.patient_code}</span>
                        {" · "}
                        <span className="font-semibold text-success">
                          {completedByPatient.get(p.id) ?? 0}
                        </span>{" "}
                        sessions
                        {p.profile_id ? " · Portal" : ""}
                      </p>
                    </div>
                  </Link>
                  <TreatmentStatusBadge status={p.treatment_status} />
                  <PatientActions patient={p} program={activeProgram.get(p.id) ?? null} />
                </div>
                {p.diagnosis ? (
                  <div className="mt-2">
                    <Badge variant="muted">{p.diagnosis}</Badge>
                  </div>
                ) : null}
              </Card>
            ))}
          </div>

          {/* Desktop: table */}
          <Card className="hidden overflow-hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Patient</TableHead>
                <TableHead>ID</TableHead>
                <TableHead className="hidden md:table-cell">Diagnosis</TableHead>
                <TableHead className="hidden lg:table-cell">Age</TableHead>
                <TableHead>Sessions</TableHead>
                <TableHead className="hidden sm:table-cell">Registered</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-10"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((p) => {
                const age = ageFromDob(p.date_of_birth);
                return (
                  <TableRow key={p.id}>
                    <TableCell>
                      <Link
                        href={`/admin/patients/${p.id}`}
                        className="flex items-center gap-3 font-medium hover:text-primary"
                      >
                        <PersonAvatar name={p.full_name} avatarUrl={p.profile?.avatar_url} />
                        <span className="min-w-0">
                          <span className="block truncate">{p.full_name}</span>
                          {p.profile_id ? (
                            <span className="text-xs font-normal text-success">
                              Portal active
                            </span>
                          ) : (
                            <span className="text-xs font-normal text-muted-foreground">
                              No portal login
                            </span>
                          )}
                        </span>
                      </Link>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {p.patient_code}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      {p.diagnosis ? (
                        <Badge variant="muted">{p.diagnosis}</Badge>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      {age != null ? `${age} yrs` : "—"}
                    </TableCell>
                    <TableCell>
                      <span className="font-semibold text-success">
                        {completedByPatient.get(p.id) ?? 0}
                      </span>
                      <span className="text-xs text-muted-foreground"> done</span>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell text-muted-foreground">
                      {formatDate(p.registration_date)}
                    </TableCell>
                    <TableCell>
                      <TreatmentStatusBadge status={p.treatment_status} />
                    </TableCell>
                    <TableCell>
                      <PatientActions patient={p} program={activeProgram.get(p.id) ?? null} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          </Card>
        </>
      )}
    </div>
  );
}
