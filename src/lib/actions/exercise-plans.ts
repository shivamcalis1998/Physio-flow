"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { assertAdmin } from "@/lib/auth";
import { notifyUser } from "@/lib/notify";
import type { ActionResult } from "./patients";

const planItemSchema = z.object({
  exercise_id: z.string().uuid(),
  sets: z.coerce.number().int().min(0).nullable().optional(),
  reps: z.coerce.number().int().min(0).nullable().optional(),
  duration: z.string().trim().nullable().optional(),
  frequency: z.string().trim().nullable().optional(),
  instructions: z.string().trim().nullable().optional(),
});

const planSchema = z.object({
  patient_id: z.string().uuid(),
  title: z.string().trim().min(2, "Give the plan a title"),
  notes: z.string().trim().optional().nullable(),
  start_date: z.string().optional().nullable(),
  end_date: z.string().optional().nullable(),
  publish: z.boolean().default(true),
  items: z.array(planItemSchema).min(1, "Add at least one exercise"),
});

export type PlanInput = z.input<typeof planSchema>;

export async function createExercisePlan(input: PlanInput): Promise<ActionResult> {
  try {
    const session = await assertAdmin();
    const parsed = planSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid data" };
    }
    const { items, publish, ...plan } = parsed.data;
    const supabase = createClient();

    const { data: planRow, error: planErr } = await supabase
      .from("patient_exercise_plans")
      .insert({
        patient_id: plan.patient_id,
        title: plan.title,
        notes: plan.notes ?? null,
        start_date: plan.start_date || null,
        end_date: plan.end_date || null,
        published: publish,
        created_by: session.userId,
      })
      .select("id")
      .single();
    if (planErr || !planRow) return { ok: false, error: planErr?.message ?? "Failed" };

    const itemRows = items.map((it, i) => ({
      plan_id: planRow.id,
      exercise_id: it.exercise_id,
      sets: it.sets ?? null,
      reps: it.reps ?? null,
      duration: it.duration || null,
      frequency: it.frequency || null,
      instructions: it.instructions || null,
      sort_order: i,
    }));
    const { error: itemsErr } = await supabase.from("exercise_plan_items").insert(itemRows);
    if (itemsErr) return { ok: false, error: itemsErr.message };

    // Notify the patient if they have a portal login and the plan is published.
    if (publish) {
      const { data: patient } = await supabase
        .from("patients")
        .select("profile_id, full_name")
        .eq("id", plan.patient_id)
        .single();
      if (patient?.profile_id) {
        await notifyUser(supabase, {
          recipientId: patient.profile_id,
          type: "new_plan",
          title: "New exercise plan",
          body: `Khushboo has prescribed a new plan: ${plan.title}.`,
          link: "/portal/exercises",
        });
      }
    }

    revalidatePath(`/admin/patients/${plan.patient_id}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function setPlanPublished(
  planId: string,
  patientId: string,
  published: boolean
): Promise<ActionResult> {
  try {
    await assertAdmin();
    const supabase = createClient();
    const { error } = await supabase
      .from("patient_exercise_plans")
      .update({ published })
      .eq("id", planId);
    if (error) return { ok: false, error: error.message };
    revalidatePath(`/admin/patients/${patientId}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function deleteExercisePlan(
  planId: string,
  patientId: string
): Promise<ActionResult> {
  try {
    await assertAdmin();
    const supabase = createClient();
    const { error } = await supabase
      .from("patient_exercise_plans")
      .delete()
      .eq("id", planId);
    if (error) return { ok: false, error: error.message };
    revalidatePath(`/admin/patients/${patientId}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
