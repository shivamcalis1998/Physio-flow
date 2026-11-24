import { PageHeader } from "@/components/shared/page-header";
import { createClient } from "@/lib/supabase/server";
import { AnatomyExplorer } from "@/components/anatomy/anatomy-explorer";
import { REGIONS } from "@/lib/anatomy/data";
import type { Exercise } from "@/lib/supabase/database.types";
import type { BodyRegion } from "@/lib/anatomy/types";

export const dynamic = "force-dynamic";

export default async function AnatomyPage({
  searchParams,
}: {
  searchParams: { region?: string };
}) {
  const supabase = createClient();
  const { data: library } = await supabase
    .from("exercise_library")
    .select("*")
    .order("name");

  const regionParam = searchParams.region;
  const initialRegion =
    regionParam && REGIONS.some((r) => r.id === regionParam)
      ? (regionParam as BodyRegion)
      : null;

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader
        title="Anatomy Explorer"
        description="Interactive 3D muscular & skeletal reference — select a structure to see its anatomy and linked exercises. Educational reference only; not patient-specific findings."
      />
      <AnatomyExplorer
        library={(library as Exercise[]) ?? []}
        initialRegion={initialRegion}
      />
    </div>
  );
}
