"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { assertAdmin } from "@/lib/auth";
import { progressSchema, type ProgressInput } from "@/lib/validation/progress";
import type { ActionResult } from "./patients";

export async function addProgressRecord(input: ProgressInput): Promise<ActionResult> {
  try {
    const session = await assertAdmin();
    const parsed = progressSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid data" };
    }
    const supabase = createClient();
    const { error } = await supabase
      .from("progress_records")
      .insert({ ...parsed.data, created_by: session.userId });
    if (error) return { ok: false, error: error.message };
    revalidatePath(`/admin/patients/${parsed.data.patient_id}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
