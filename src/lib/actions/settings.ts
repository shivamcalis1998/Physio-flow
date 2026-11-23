"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { assertAdmin } from "@/lib/auth";
import type { ActionResult } from "./patients";

const settingsSchema = z.object({
  therapist_name: z.string().trim().min(1, "Name is required"),
  qualifications: z.string().trim().optional().nullable(),
  clinic_name: z.string().trim().min(1, "Clinic name is required"),
  clinic_address: z.string().trim().optional().nullable(),
  contact_phone: z.string().trim().optional().nullable(),
  contact_email: z.string().trim().optional().nullable(),
  working_hours_note: z.string().trim().optional().nullable(),
  default_appointment_mins: z.coerce.number().int().min(5).max(240),
});

export type SettingsInput = z.input<typeof settingsSchema>;

export async function updatePracticeSettings(input: SettingsInput): Promise<ActionResult> {
  try {
    const session = await assertAdmin();
    const parsed = settingsSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid data" };
    }
    const { working_hours_note, ...rest } = parsed.data;
    const supabase = createClient();

    const { error } = await supabase
      .from("practice_settings")
      .update({
        ...rest,
        qualifications: rest.qualifications || null,
        clinic_address: rest.clinic_address || null,
        contact_phone: rest.contact_phone || null,
        contact_email: rest.contact_email || null,
        working_hours: working_hours_note ? { note: working_hours_note } : null,
      })
      .eq("id", true);
    if (error) return { ok: false, error: error.message };

    // Keep the admin's display name in sync for the header/avatar.
    await supabase
      .from("profiles")
      .update({ full_name: rest.therapist_name })
      .eq("id", session.userId);

    revalidatePath("/admin/settings");
    revalidatePath("/admin");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
