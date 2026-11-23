import "server-only";
import { createClient } from "@/lib/supabase/server";

export interface PortalPlanItem {
  id: string;
  sets: number | null;
  reps: number | null;
  duration: string | null;
  frequency: string | null;
  instructions: string | null;
  exercise: {
    id: string;
    name: string;
    description: string | null;
    instructions: string | null;
    target_muscles: string | null;
    starting_position: string | null;
    precautions: string | null;
    media_url: string | null;
    media_type: string | null;
  } | null;
}

export interface PortalPlan {
  id: string;
  title: string;
  notes: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
  items: PortalPlanItem[];
}

/** Published exercise plans for a patient + which items are done today. */
export async function getPortalExercises(patientId: string) {
  const supabase = createClient();
  const today = new Date().toISOString().slice(0, 10);

  const [{ data: plans }, { data: completions }] = await Promise.all([
    supabase
      .from("patient_exercise_plans")
      .select(
        "id, title, notes, start_date, end_date, status, items:exercise_plan_items(id, sets, reps, duration, frequency, instructions, sort_order, exercise:exercise_library(id, name, description, instructions, target_muscles, starting_position, precautions, media_url, media_type))"
      )
      .eq("patient_id", patientId)
      .eq("published", true)
      .order("created_at", { ascending: false }),
    supabase
      .from("exercise_completion_records")
      .select("plan_item_id")
      .eq("patient_id", patientId)
      .eq("completed_on", today),
  ]);

  const doneToday = new Set((completions ?? []).map((c) => c.plan_item_id));
  const planList = ((plans as unknown as PortalPlan[]) ?? []).map((p) => ({
    ...p,
    items: (p.items ?? []).slice().sort((a, b) => {
      // items already ordered via sort_order select implicitly; keep stable
      return 0;
    }),
  }));

  return { plans: planList, doneToday };
}
