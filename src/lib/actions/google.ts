"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertAdmin } from "@/lib/auth";
import type { ActionResult } from "./patients";

/** Disconnect Google Calendar (removes the stored tokens). */
export async function disconnectCalendar(): Promise<ActionResult> {
  try {
    const session = await assertAdmin();
    const admin = createAdminClient();
    const { error } = await admin
      .from("google_integration")
      .delete()
      .eq("admin_user_id", session.userId);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/admin/settings");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
