"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertAdmin } from "@/lib/auth";
import { sendEmail } from "@/lib/email";
import { notifyUser } from "@/lib/notify";
import type { ActionResult } from "./patients";
import type { RequestStatus } from "@/lib/supabase/database.types";

const bookingSchema = z.object({
  full_name: z.string().trim().min(2, "Please enter your name"),
  phone: z.string().trim().min(6, "Please enter a phone number"),
  email: z
    .string()
    .trim()
    .email("Enter a valid email")
    .optional()
    .or(z.literal(""))
    .transform((v) => (v && v.length ? v : null)),
  address: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length ? v : null)),
  latitude: z
    .union([z.number(), z.string(), z.null()])
    .optional()
    .transform((v) => (v === null || v === undefined || v === "" ? null : Number(v))),
  longitude: z
    .union([z.number(), z.string(), z.null()])
    .optional()
    .transform((v) => (v === null || v === undefined || v === "" ? null : Number(v))),
  preferred_date: z
    .string()
    .optional()
    .transform((v) => (v && v.length ? v : null)),
  preferred_time: z
    .string()
    .optional()
    .transform((v) => (v && v.length ? v : null)),
  reason: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length ? v : null)),
});

export type BookingInput = z.input<typeof bookingSchema>;

/** PUBLIC: a prospective patient submits an appointment request. */
export async function submitAppointmentRequest(input: BookingInput): Promise<ActionResult> {
  const parsed = bookingSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid data" };
  }

  // Use the service-role client: the submitter is anonymous, and we also want
  // to create an admin notification + send an email in the same step.
  const admin = createAdminClient();

  // "Book once": block a duplicate if this email already has a pending request
  // or an active program. (A completed patient CAN re-request — no active program.)
  if (parsed.data.email) {
    const { data: pendingReq } = await admin
      .from("appointment_requests")
      .select("id")
      .eq("email", parsed.data.email)
      .in("status", ["new", "contacted"])
      .maybeSingle();
    if (pendingReq) {
      return {
        ok: false,
        error: "We already have a request from this email. We'll be in touch soon.",
      };
    }
    const { data: pt } = await admin
      .from("patients")
      .select("id")
      .eq("email", parsed.data.email)
      .maybeSingle();
    if (pt) {
      const { count: activeProg } = await admin
        .from("treatment_programs")
        .select("id", { count: "exact", head: true })
        .eq("patient_id", pt.id)
        .eq("status", "active");
      if ((activeProg ?? 0) > 0) {
        return {
          ok: false,
          error: "You already have an active program. Please log in to your portal.",
        };
      }
    }
  }

  const { error } = await admin.from("appointment_requests").insert(parsed.data);
  if (error) return { ok: false, error: error.message };

  // Notify the admin in-app.
  const { data: adminRole } = await admin
    .from("user_roles")
    .select("user_id")
    .eq("role", "admin")
    .maybeSingle();
  if (adminRole?.user_id) {
    await notifyUser(admin, {
      recipientId: adminRole.user_id,
      type: "system",
      title: "New appointment request",
      body: `${parsed.data.full_name} requested an appointment${
        parsed.data.preferred_date ? ` for ${parsed.data.preferred_date}` : ""
      }.`,
      link: "/admin/requests",
    });
  }

  // Email the admin (no-op if Resend isn't configured yet).
  const adminEmail = process.env.ADMIN_EMAIL;
  if (adminEmail) {
    await sendEmail({
      to: adminEmail,
      subject: `New appointment request — ${parsed.data.full_name}`,
      replyTo: parsed.data.email ?? undefined,
      html: `
        <h2>New appointment request</h2>
        <p><strong>Name:</strong> ${parsed.data.full_name}</p>
        <p><strong>Phone:</strong> ${parsed.data.phone}</p>
        <p><strong>Email:</strong> ${parsed.data.email ?? "—"}</p>
        <p><strong>Preferred:</strong> ${parsed.data.preferred_date ?? "—"} ${parsed.data.preferred_time ?? ""}</p>
        <p><strong>Reason:</strong> ${parsed.data.reason ?? "—"}</p>
        <p>Open the admin "Requests" page to respond.</p>
      `,
    });
  }

  revalidatePath("/admin/requests");
  revalidatePath("/admin");
  return { ok: true };
}

/** ADMIN: update a request's status / notes. */
export async function updateRequestStatus(
  id: string,
  status: RequestStatus,
  adminNotes?: string
): Promise<ActionResult> {
  try {
    await assertAdmin();
    const supabase = createClient();
    const patch: Record<string, unknown> = { status };
    if (adminNotes !== undefined) patch.admin_notes = adminNotes;
    const { error } = await supabase.from("appointment_requests").update(patch).eq("id", id);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/admin/requests");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** ADMIN: convert a request into a real patient record. */
export async function convertRequestToPatient(id: string): Promise<ActionResult<{ patientId: string }>> {
  try {
    const session = await assertAdmin();
    const supabase = createClient();
    const { data: req } = await supabase
      .from("appointment_requests")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (!req) return { ok: false, error: "Request not found" };

    const { data: patient, error } = await supabase
      .from("patients")
      .insert({
        full_name: req.full_name,
        phone: req.phone,
        email: req.email,
        main_complaint: req.reason,
        created_by: session.userId,
      })
      .select("id")
      .single();
    if (error) return { ok: false, error: error.message };

    await supabase
      .from("appointment_requests")
      .update({ status: "scheduled", converted_patient_id: patient.id })
      .eq("id", id);

    revalidatePath("/admin/requests");
    revalidatePath("/admin/patients");
    return { ok: true, data: { patientId: patient.id } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function deleteRequest(id: string): Promise<ActionResult> {
  try {
    await assertAdmin();
    const supabase = createClient();
    const { error } = await supabase.from("appointment_requests").delete().eq("id", id);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/admin/requests");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
