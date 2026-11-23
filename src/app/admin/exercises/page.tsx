import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shared/page-header";
import { ExerciseLibrary } from "@/components/admin/exercise-library";
import type { Exercise, ExerciseCategory } from "@/lib/supabase/database.types";

export const dynamic = "force-dynamic";

export default async function ExercisesPage() {
  const supabase = createClient();
  const [{ data: exercises }, { data: categories }] = await Promise.all([
    supabase.from("exercise_library").select("*").order("name"),
    supabase.from("exercise_categories").select("*").order("sort"),
  ]);

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader
        title="Exercise library"
        description="Your categorised bank of rehabilitation exercises."
      />
      <ExerciseLibrary
        exercises={(exercises as Exercise[]) ?? []}
        categories={(categories as ExerciseCategory[]) ?? []}
      />
    </div>
  );
}
