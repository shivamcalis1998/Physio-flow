"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertAdmin } from "@/lib/auth";
import { patientSchema, type PatientInput } from "@/lib/validation/patient";

export interface ActionResult<T = unknown> {
  ok: boolean;
  error?: string;
  data?: T;
}

export async function createPatient(input: PatientInput): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await assertAdmin();
    const parsed = patientSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid data" };
    }
    const supabase = createClient();
    const { data, error } = await supabase
      .from("patients")
      .insert({ ...parsed.data, created_by: session.userId })
      .select("id")
      .single();
    if (error) return { ok: false, error: error.message };

    revalidatePath("/admin/patients");
    revalidatePath("/admin");
    return { ok: true, data: { id: data.id } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function updatePatient(
  id: string,
  input: PatientInput
): Promise<ActionResult> {
  try {
    await assertAdmin();
    const parsed = patientSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid data" };
    }
    const supabase = createClient();
    const { error } = await supabase.from("patients").update(parsed.data).eq("id", id);
    if (error) return { ok: false, error: error.message };

    revalidatePath(`/admin/patients/${id}`);
    revalidatePath("/admin/patients");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function setPatientStatus(
  id: string,
  status: "active" | "inactive" | "completed" | "archived"
): Promise<ActionResult> {
  try {
    await assertAdmin();
    const supabase = createClient();
    const { error } = await supabase
      .from("patients")
      .update({ treatment_status: status })
      .eq("id", id);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/admin/patients");
    revalidatePath(`/admin/patients/${id}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/**
 * Permanently delete a patient and ALL of their data. Irreversible.
 *
 * Deleting the patient row cascades to their appointments, treatment sessions,
 * clinical assessments, progress records, exercise plans (+ items/completions),
 * treatment programs, reminders, documents and shared report rows. Any public
 * booking request that was converted into this patient simply has its link
 * nulled (the request stays in the inbox history).
 *
 * If the patient had a portal login, that account is also removed, which
 * cascades their profile + notifications and frees the email for future use.
 * Uses the service-role client (admin-only, server only).
 */
export async function deletePatient(id: string): Promise<ActionResult> {
  try {
    await assertAdmin();
    const admin = createAdminClient();

    const { data: patient, error: pErr } = await admin
      .from("patients")
      .select("id, profile_id")
      .eq("id", id)
      .single();
    if (pErr || !patient) return { ok: false, error: "Patient not found" };

    // Never allow deleting a record linked to the single admin account.
    if (patient.profile_id) {
      const { data: roleRow } = await admin
        .from("user_roles")
        .select("role")
        .eq("user_id", patient.profile_id)
        .maybeSingle();
      if (roleRow?.role === "admin") {
        return { ok: false, error: "This record is linked to the admin account and cannot be deleted." };
      }
    }

    const { error: delErr } = await admin.from("patients").delete().eq("id", id);
    if (delErr) return { ok: false, error: delErr.message };

    // Remove the linked portal login (cascades profile + notifications).
    // Non-fatal: the patient data is already gone if this step fails.
    if (patient.profile_id) {
      await admin.auth.admin.deleteUser(patient.profile_id).catch(() => {});
    }

    revalidatePath("/admin/patients");
    revalidatePath("/admin");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/**
 * Create / invite a login account for a patient and link it to their record.
 * Uses the service-role client (server only). Sends an invite email with a
 * setup link so the patient can create their own password.
 */
export async function invitePatientAccount(
  patientId: string
): Promise<ActionResult<{ invited: boolean; email: string }>> {
  try {
    await assertAdmin();
    const supabase = createClient();
    const { data: patient, error: pErr } = await supabase
      .from("patients")
      .select("id, email, full_name, profile_id")
      .eq("id", patientId)
      .single();
    if (pErr || !patient) return { ok: false, error: "Patient not found" };
    if (!patient.email) return { ok: false, error: "Add an email to the patient first." };
    if (patient.profile_id) {
      return { ok: false, error: "This patient already has a login account." };
    }

    const admin = createAdminClient();
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

    const { data: invited, error: inviteErr } = await admin.auth.admin.inviteUserByEmail(
      patient.email,
      {
        redirectTo: `${siteUrl}/auth/callback?next=/setup-account`,
        data: { full_name: patient.full_name },
      }
    );
    if (inviteErr || !invited.user) {
      return { ok: false, error: inviteErr?.message ?? "Could not send invite" };
    }

    // The signup trigger assigns role 'patient'. Link the profile to this patient.
    const { error: linkErr } = await admin
      .from("patients")
      .update({ profile_id: invited.user.id })
      .eq("id", patientId);
    if (linkErr) return { ok: false, error: linkErr.message };

    revalidatePath(`/admin/patients/${patientId}`);
    return { ok: true, data: { invited: true, email: patient.email } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
