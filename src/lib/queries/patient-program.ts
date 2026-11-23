import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { TreatmentProgram, ProgramDay } from "@/lib/supabase/database.types";

export interface ProgramRoutineItem {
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
    precautions: string | null;
    media_url: string | null;
    media_type: string | null;
  } | null;
}

export interface PatientProgram extends TreatmentProgram {
  exercises: ProgramRoutineItem[];
  days: ProgramDay[];
}

/** The patient's most recent program (active or completed) with routine + days. */
export async function getPatientProgram(patientId: string): Promise<PatientProgram | null> {
  const supabase = createClient();
  const { data } = await supabase
    .from("treatment_programs")
    .select(
      "*, exercises:program_exercises(id, sets, reps, duration, frequency, instructions, sort_order, exercise:exercise_library(id, name, description, instructions, precautions, media_url, media_type)), days:program_days(*)"
    )
    .eq("patient_id", patientId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!data) return null;
  const program = data as unknown as PatientProgram;
  program.exercises = (program.exercises ?? []).slice();
  program.days = (program.days ?? []).slice().sort((a, b) => a.day_number - b.day_number);
  return program;
}
