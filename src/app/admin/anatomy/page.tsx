import { PageHeader } from "@/components/shared/page-header";
import { createClient } from "@/lib/supabase/server";
import {
  AnatomyExplorer,
  type ExplorerPatient,
} from "@/components/anatomy/anatomy-explorer";
import { REGIONS } from "@/lib/anatomy/data";
import type { Exercise } from "@/lib/supabase/database.types";
import type { BodyRegion } from "@/lib/anatomy/types";

export const dynamic = "force-dynamic";

const isRegion = (r: string): r is BodyRegion => REGIONS.some((x) => x.id === r);

export default async function AnatomyPage({
  searchParams,
}: {
  searchParams: { region?: string; patient?: string };
}) {
  const supabase = createClient();
  const { data: library } = await supabase
    .from("exercise_library")
    .select("*")
    .order("name");

  // Optional patient context (opened from a patient profile).
  let patient: ExplorerPatient | null = null;
  if (searchParams.patient) {
    const { data: p } = await supabase
      .from("patients")
      .select("id, full_name, diagnosis")
      .eq("id", searchParams.patient)
      .maybeSingle();
    if (p) {
      const { data: assessments } = await supabase
        .from("body_map_assessments")
        .select("points:body_map_points(region)")
        .eq("patient_id", p.id)
        .order("assessment_date", { ascending: false })
        .limit(5);
      const regionSet = new Set<BodyRegion>();
      for (const a of (assessments as unknown as { points: { region: string }[] }[]) ?? [])
        for (const pt of a.points ?? []) if (isRegion(pt.region)) regionSet.add(pt.region);
      patient = {
        id: p.id,
        name: p.full_name,
        diagnosis: p.diagnosis,
        regions: [...regionSet],
      };
    }
  }

  const initialRegion =
    searchParams.region && isRegion(searchParams.region) ? searchParams.region : null;

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader
        title="Anatomy Explorer"
        description="Interactive 3D muscular & skeletal reference — select a structure to see its anatomy and linked exercises. Educational reference only; not patient-specific findings."
      />
      <AnatomyExplorer
        library={(library as Exercise[]) ?? []}
        initialRegion={initialRegion}
        patient={patient}
      />
    </div>
  );
}
