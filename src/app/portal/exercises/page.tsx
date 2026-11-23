import { requirePatient } from "@/lib/auth";
import { getPatientProgram } from "@/lib/queries/patient-program";
import { PageHeader } from "@/components/shared/page-header";
import { ProgramView } from "@/components/portal/program-view";

export const dynamic = "force-dynamic";

export default async function PortalExercisesPage() {
  const { patient } = await requirePatient();
  const program = await getPatientProgram(patient.id);

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader
        title="My exercises"
        description="Your daily routine and your day-by-day progress, updated by Khushboo."
      />
      <ProgramView program={program} showRoutine />
    </div>
  );
}
