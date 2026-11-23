"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { assertAdmin } from "@/lib/auth";
import { notifyUser } from "@/lib/notify";
import type { ActionResult } from "./patients";
import type { ReminderStatus } from "@/lib/supabase/database.types";

const reminderSchema = z.object({
  patient_id: z
    .string()
    .uuid()
    .optional()
    .or(z.literal(""))
    .transform((v) => (v && v.length ? v : null)),
  type: z.enum([
    "appointment",
    "follow_up",
    "missed",
    "inactivity",
    "plan_review",
    "documentation",
    "reassessment",
    "custom",
  ]),
  title: z.string().trim().min(2, "Title is required"),
  message: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length ? v : null)),
  due_at: z
    .string()
    .optional()
    .transform((v) => (v && v.length ? new Date(v).toISOString() : null)),
  notify_patient: z.boolean().default(false),
});

export type ReminderInput = z.input<typeof reminderSchema>;

export async function createReminder(input: ReminderInput): Promise<ActionResult> {
  try {
    const session = await assertAdmin();
    const parsed = reminderSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid data" };
    }
    const { notify_patient, ...reminder } = parsed.data;
    const supabase = createClient();
    const { error } = await supabase
      .from("reminders")
      .insert({ ...reminder, created_by: session.userId });
    if (error) return { ok: false, error: error.message };

    // Optionally push an in-app notification to the linked patient.
    if (notify_patient && reminder.patient_id) {
      const { data: patient } = await supabase
        .from("patients")
        .select("profile_id")
        .eq("id", reminder.patient_id)
        .single();
      if (patient?.profile_id) {
        await notifyUser(supabase, {
          recipientId: patient.profile_id,
          type: reminder.type === "appointment" ? "appointment_reminder" : "follow_up",
          title: reminder.title,
          body: reminder.message,
          link: "/portal/notifications",
        });
      }
    }

    revalidatePath("/admin/reminders");
    revalidatePath("/admin");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function setReminderStatus(
  id: string,
  status: ReminderStatus
): Promise<ActionResult> {
  try {
    await assertAdmin();
    const supabase = createClient();
    const { error } = await supabase.from("reminders").update({ status }).eq("id", id);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/admin/reminders");
    revalidatePath("/admin");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function deleteReminder(id: string): Promise<ActionResult> {
  try {
    await assertAdmin();
    const supabase = createClient();
    const { error } = await supabase.from("reminders").delete().eq("id", id);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/admin/reminders");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
