"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";
import type { ActionResult } from "./patients";

/** Mark one of the CURRENT user's notifications read (works for admin or patient). */
export async function markNotificationRead(id: string): Promise<ActionResult> {
  try {
    const session = await getSession();
    if (!session) return { ok: false, error: "Not authenticated" };
    const supabase = createClient();
    const { error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", id)
      .eq("recipient_id", session.userId);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/admin/notifications");
    revalidatePath("/portal/notifications");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Mark ALL of the current user's notifications read. */
export async function markAllNotificationsRead(): Promise<ActionResult> {
  try {
    const session = await getSession();
    if (!session) return { ok: false, error: "Not authenticated" };
    const supabase = createClient();
    const { error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .is("read_at", null)
      .eq("recipient_id", session.userId);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/admin/notifications");
    revalidatePath("/portal/notifications");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
