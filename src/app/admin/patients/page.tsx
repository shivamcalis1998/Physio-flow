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
}

export default async function PatientsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const supabase = createClient();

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

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader
        title="Patients"
        description="Everyone in your care, searchable and filterable."
        actions={<AddPatientButton />}
      />

      <Card className="p-4">
        <PatientFilters diagnoses={diagnoses} />
      </Card>

      {list.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No patients match"
          description="Try adjusting your search or filters, or add a new patient."
          action={<AddPatientButton />}
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Patient</TableHead>
                <TableHead>ID</TableHead>
                <TableHead className="hidden md:table-cell">Diagnosis</TableHead>
                <TableHead className="hidden lg:table-cell">Age</TableHead>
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
                    <TableCell className="hidden sm:table-cell text-muted-foreground">
                      {formatDate(p.registration_date)}
                    </TableCell>
                    <TableCell>
                      <TreatmentStatusBadge status={p.treatment_status} />
                    </TableCell>
                    <TableCell>
                      <PatientActions patient={p} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
