"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { assertAdmin } from "@/lib/auth";
import { sessionSchema, type SessionInput } from "@/lib/validation/session";
import type { ActionResult } from "./patients";

/**
 * Add a NEW treatment session. Always inserts — never overwrites prior history.
 * session_number is assigned automatically by a DB trigger.
 */
export async function addTreatmentSession(input: SessionInput): Promise<ActionResult> {
  try {
    const session = await assertAdmin();
    const parsed = sessionSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid data" };
    }
    const supabase = createClient();
    const { error } = await supabase
      .from("treatment_sessions")
      .insert({ ...parsed.data, created_by: session.userId });
    if (error) return { ok: false, error: error.message };

    // Optionally record the pain score as a progress data point for charts.
    if (parsed.data.pain_score != null) {
      await supabase.from("progress_records").insert({
        patient_id: parsed.data.patient_id,
        recorded_on: parsed.data.session_date,
        metric: "pain",
        value: parsed.data.pain_score,
        unit: "0–10",
        created_by: session.userId,
      });
    }

    revalidatePath(`/admin/patients/${parsed.data.patient_id}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
