"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { assertAdmin } from "@/lib/auth";
import {
  generateTreatmentSummary,
  generatePeriodReport,
  generateFullReport,
} from "@/lib/pdf/generate";
import { sendEmail } from "@/lib/email";
import { notifyUser } from "@/lib/notify";
import type { ActionResult } from "./patients";

/**
 * Generate a patient's treatment-summary PDF, store it privately, and share it
 * to their portal (it then appears under "Shared reports" for download).
 */
export async function shareTreatmentSummary(patientId: string): Promise<ActionResult> {
  try {
    const session = await assertAdmin();
    const pdf = await generateTreatmentSummary(patientId);
    if (!pdf) return { ok: false, error: "Patient not found" };

    const supabase = createClient();
    // Path convention: "<patientId>/..." so storage RLS can verify ownership.
    const path = `${patientId}/treatment-summary-${Date.now()}.pdf`;
    const { error: upErr } = await supabase.storage
      .from("reports")
      .upload(path, pdf.buffer, { contentType: "application/pdf", upsert: true });
    if (upErr) return { ok: false, error: upErr.message };

    const { error: insErr } = await supabase.from("shared_reports").insert({
      patient_id: patientId,
      title: `Treatment summary · ${new Date().toLocaleDateString("en-GB")}`,
      type: "treatment_summary",
      file_path: path,
      is_shared: true,
      created_by: session.userId,
    });
    if (insErr) return { ok: false, error: insErr.message };

    // Notify the patient (in-app + email with the PDF attached).
    const { data: patient } = await supabase
      .from("patients")
      .select("profile_id, email, full_name")
      .eq("id", patientId)
      .maybeSingle();
    if (patient?.profile_id) {
      await notifyUser(supabase, {
        recipientId: patient.profile_id,
        type: "system",
        title: "A new report was shared with you",
        body: "Khushboo shared a treatment summary. Open My Progress to download it.",
        link: "/portal/progress",
      });
    }
    if (patient?.email) {
      await sendEmail({
        to: patient.email,
        subject: "Your physiotherapy treatment summary",
        html: `<p>Hi ${patient.full_name},</p><p>Khushboo has shared your treatment summary — it's attached to this email, and also available under <strong>My Progress</strong> in your portal.</p>`,
        attachments: [{ filename: pdf.filename, content: pdf.buffer.toString("base64") }],
      });
    }

    revalidatePath(`/admin/patients/${patientId}`);
    revalidatePath("/admin/reports");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Generate a period/billing report, store it, and share it to the patient. */
export async function sharePeriodReport(
  patientId: string,
  from: string,
  to: string,
  rate: number
): Promise<ActionResult> {
  try {
    const session = await assertAdmin();
    if (!from || !to) return { ok: false, error: "Pick a date range" };
    const pdf = await generatePeriodReport(patientId, from, to, rate);
    if (!pdf) return { ok: false, error: "Patient not found" };

    const supabase = createClient();
    const path = `${patientId}/period-${from}_${to}-${Date.now()}.pdf`;
    const { error: upErr } = await supabase.storage
      .from("reports")
      .upload(path, pdf.buffer, { contentType: "application/pdf", upsert: true });
    if (upErr) return { ok: false, error: upErr.message };

    const { error: insErr } = await supabase.from("shared_reports").insert({
      patient_id: patientId,
      title: `Report ${from} to ${to}`,
      type: "period_report",
      file_path: path,
      is_shared: true,
      created_by: session.userId,
    });
    if (insErr) return { ok: false, error: insErr.message };

    const { data: patient } = await supabase
      .from("patients")
      .select("profile_id, email, full_name")
      .eq("id", patientId)
      .maybeSingle();
    if (patient?.profile_id) {
      await notifyUser(supabase, {
        recipientId: patient.profile_id,
        type: "system",
        title: "A new report was shared with you",
        body: "Khushboo shared a treatment & billing report. Open My Progress to download it.",
        link: "/portal/progress",
      });
    }
    if (patient?.email) {
      await sendEmail({
        to: patient.email,
        subject: "Your physiotherapy treatment & billing report",
        html: `<p>Hi ${patient.full_name},</p><p>Khushboo has shared your treatment & billing report for ${from} to ${to} — it's attached to this email, and also available under <strong>My Progress</strong> in your portal.</p>`,
        attachments: [{ filename: pdf.filename, content: pdf.buffer.toString("base64") }],
      });
    }

    revalidatePath(`/admin/patients/${patientId}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/**
 * Generate the FULL report (bill + sessions + assessments + summary), store it,
 * and share it to the patient's portal.
 */
export async function shareFullReport(
  patientId: string,
  from: string,
  to: string,
  rate: number,
  include: { bill: boolean; assessment: boolean; summary: boolean } = {
    bill: true,
    assessment: true,
    summary: true,
  }
): Promise<ActionResult> {
  try {
    const session = await assertAdmin();
    if (!from || !to) return { ok: false, error: "Pick a date range" };
    const pdf = await generateFullReport(patientId, from, to, rate, include);
    if (!pdf) return { ok: false, error: "Patient not found" };

    const supabase = createClient();
    const path = `${patientId}/full-${from}_${to}-${Date.now()}.pdf`;
    const { error: upErr } = await supabase.storage
      .from("reports")
      .upload(path, pdf.buffer, { contentType: "application/pdf", upsert: true });
    if (upErr) return { ok: false, error: upErr.message };

    const { error: insErr } = await supabase.from("shared_reports").insert({
      patient_id: patientId,
      title: `Full report ${from} to ${to}`,
      type: "period_report",
      file_path: path,
      is_shared: true,
      created_by: session.userId,
    });
    if (insErr) return { ok: false, error: insErr.message };

    const { data: patient } = await supabase
      .from("patients")
      .select("profile_id, email, full_name")
      .eq("id", patientId)
      .maybeSingle();
    if (patient?.profile_id) {
      await notifyUser(supabase, {
        recipientId: patient.profile_id,
        type: "system",
        title: "A new report was shared with you",
        body: "Khushboo shared your full treatment report. Open My Progress to download it.",
        link: "/portal/progress",
      });
    }
    if (patient?.email) {
      await sendEmail({
        to: patient.email,
        subject: "Your full physiotherapy report",
        html: `<p>Hi ${patient.full_name},</p><p>Khushboo has shared your full physiotherapy report for ${from} to ${to} — bill, sessions, assessments and summary. It's attached to this email, and also available under <strong>My Progress</strong> in your portal.</p>`,
        attachments: [{ filename: pdf.filename, content: pdf.buffer.toString("base64") }],
      });
    }

    revalidatePath(`/admin/patients/${patientId}`);
    revalidatePath("/admin/reports");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Stop sharing a report (and remove the stored file). */
export async function unshareReport(id: string): Promise<ActionResult> {
  try {
    await assertAdmin();
    const supabase = createClient();
    const { data: report } = await supabase
      .from("shared_reports")
      .select("file_path, patient_id")
      .eq("id", id)
      .maybeSingle();
    if (report?.file_path) {
      await supabase.storage.from("reports").remove([report.file_path]);
    }
    await supabase.from("shared_reports").delete().eq("id", id);
    if (report?.patient_id) revalidatePath(`/admin/patients/${report.patient_id}`);
    revalidatePath("/admin/reports");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
