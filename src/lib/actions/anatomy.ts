"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { assertAdmin } from "@/lib/auth";
import { notifyUser } from "@/lib/notify";
import type { ActionResult } from "./patients";

/**
 * ADMIN: append a structure's related exercises to a patient's ACTIVE program
 * (creating one if none exists). Skips exercises already in the program.
 */
export async function addExercisesToActiveProgram(
  patientId: string,
  exerciseIds: string[]
): Promise<ActionResult<{ added: number; programId: string }>> {
  try {
    const session = await assertAdmin();
    const ids = z.array(z.string().uuid()).safeParse(exerciseIds);
    if (!ids.success || ids.data.length === 0) {
      return { ok: false, error: "No exercises to add" };
    }
    const supabase = createClient();

    // Find the latest active program, or start one.
    let programId: string | null = null;
    const { data: existing } = await supabase
      .from("treatment_programs")
      .select("id")
      .eq("patient_id", patientId)
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (existing) {
      programId = existing.id;
    } else {
      const { data: created, error: cErr } = await supabase
        .from("treatment_programs")
        .insert({
          patient_id: patientId,
          status: "active",
          current_day: 1,
          created_by: session.userId,
        })
        .select("id")
        .single();
      if (cErr) return { ok: false, error: cErr.message };
      programId = created.id;
    }

    // Existing routine — avoid duplicates, continue the sort order.
    const { data: current } = await supabase
      .from("program_exercises")
      .select("exercise_id, sort_order")
      .eq("program_id", programId);
    const present = new Set((current ?? []).map((r) => r.exercise_id));
    const startOrder =
      (current ?? []).reduce((m, r) => Math.max(m, r.sort_order ?? 0), 0) + 1;

    const toAdd = ids.data.filter((id) => !present.has(id));
    if (toAdd.length === 0) {
      return { ok: true, data: { added: 0, programId: programId! } };
    }

    // Pull sensible defaults from the library for each exercise.
    const { data: lib } = await supabase
      .from("exercise_library")
      .select("id, default_sets, default_reps, default_duration, default_frequency")
      .in("id", toAdd);
    const libById = new Map((lib ?? []).map((e) => [e.id, e]));

    const rows = toAdd.map((id, i) => {
      const e = libById.get(id);
      return {
        program_id: programId!,
        exercise_id: id,
        sets: e?.default_sets ?? null,
        reps: e?.default_reps ?? null,
        duration: e?.default_duration ?? null,
        frequency: e?.default_frequency ?? null,
        sort_order: startOrder + i,
      };
    });
    const { error: iErr } = await supabase.from("program_exercises").insert(rows);
    if (iErr) return { ok: false, error: iErr.message };

    // Notify the patient (in-app) if they have a login.
    const { data: patient } = await supabase
      .from("patients")
      .select("profile_id")
      .eq("id", patientId)
      .maybeSingle();
    if (patient?.profile_id) {
      await notifyUser(supabase, {
        recipientId: patient.profile_id,
        type: "new_plan",
        title: "Your exercises were updated",
        body: "New exercises were added to your program.",
        link: "/portal/exercises",
      });
    }

    revalidatePath(`/admin/patients/${patientId}`);
    return { ok: true, data: { added: toAdd.length, programId: programId! } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
