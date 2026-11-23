"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { assertPatient } from "@/lib/auth";
import type { ActionResult } from "./patients";

/**
 * Mark a prescribed exercise as done for a given day (or update feedback).
 * RLS ensures a patient can only write their own completion records.
 */
export async function logExerciseCompletion(input: {
  plan_item_id: string;
  completed_on?: string;
  status?: "done" | "partial" | "skipped";
  difficulty_feedback?: number | null;
  discomfort?: number | null;
  notes?: string | null;
}): Promise<ActionResult> {
  try {
    const { patient } = await assertPatient();
    const supabase = createClient();
    const completed_on = input.completed_on ?? new Date().toISOString().slice(0, 10);

    const { error } = await supabase.from("exercise_completion_records").upsert(
      {
        plan_item_id: input.plan_item_id,
        patient_id: patient.id,
        completed_on,
        status: input.status ?? "done",
        difficulty_feedback: input.difficulty_feedback ?? null,
        discomfort: input.discomfort ?? null,
        notes: input.notes ?? null,
      },
      { onConflict: "plan_item_id,completed_on" }
    );
    if (error) return { ok: false, error: error.message };

    revalidatePath("/portal/exercises");
    revalidatePath("/portal");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function removeExerciseCompletion(
  planItemId: string,
  completedOn: string
): Promise<ActionResult> {
  try {
    const { patient } = await assertPatient();
    const supabase = createClient();
    const { error } = await supabase
      .from("exercise_completion_records")
      .delete()
      .eq("plan_item_id", planItemId)
      .eq("completed_on", completedOn)
      .eq("patient_id", patient.id);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/portal/exercises");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

const contactSchema = z.object({
  phone: z.string().trim().optional().nullable(),
  address: z.string().trim().optional().nullable(),
  emergency_contact_name: z.string().trim().optional().nullable(),
  emergency_contact_phone: z.string().trim().optional().nullable(),
});

export async function updateMyContact(
  input: z.input<typeof contactSchema>
): Promise<ActionResult> {
  try {
    await assertPatient();
    const parsed = contactSchema.parse(input);
    const supabase = createClient();
    // Column-restricted update via SECURITY DEFINER function.
    const { error } = await supabase.rpc("patient_update_contact", {
      p_phone: parsed.phone ?? null,
      p_address: parsed.address ?? null,
      p_emergency_contact_name: parsed.emergency_contact_name ?? null,
      p_emergency_contact_phone: parsed.emergency_contact_phone ?? null,
    });
    if (error) return { ok: false, error: error.message };
    revalidatePath("/portal");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function markNotificationRead(id: string): Promise<ActionResult> {
  try {
    const { userId } = await assertPatient();
    const supabase = createClient();
    const { error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", id)
      .eq("recipient_id", userId);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/portal/notifications");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function markAllNotificationsRead(): Promise<ActionResult> {
  try {
    const { userId } = await assertPatient();
    const supabase = createClient();
    const { error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .is("read_at", null)
      .eq("recipient_id", userId);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/portal/notifications");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
