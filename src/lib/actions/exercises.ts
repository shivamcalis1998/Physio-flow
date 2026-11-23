"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { assertAdmin } from "@/lib/auth";
import { exerciseSchema, type ExerciseInput } from "@/lib/validation/exercise";
import type { ActionResult } from "./patients";

export async function createExercise(input: ExerciseInput): Promise<ActionResult> {
  try {
    const session = await assertAdmin();
    const parsed = exerciseSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid data" };
    }
    const supabase = createClient();
    const { error } = await supabase
      .from("exercise_library")
      .insert({ ...parsed.data, is_custom: true, created_by: session.userId });
    if (error) return { ok: false, error: error.message };
    revalidatePath("/admin/exercises");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function updateExercise(
  id: string,
  input: ExerciseInput
): Promise<ActionResult> {
  try {
    await assertAdmin();
    const parsed = exerciseSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid data" };
    }
    const supabase = createClient();
    const { error } = await supabase
      .from("exercise_library")
      .update(parsed.data)
      .eq("id", id);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/admin/exercises");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function deleteExercise(id: string): Promise<ActionResult> {
  try {
    await assertAdmin();
    const supabase = createClient();
    const { error } = await supabase.from("exercise_library").delete().eq("id", id);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/admin/exercises");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
