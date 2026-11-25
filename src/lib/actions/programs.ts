"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertAdmin, assertPatient } from "@/lib/auth";
import { sendEmail } from "@/lib/email";
import { notifyUser } from "@/lib/notify";
import { sendPushToUser } from "@/lib/push";
import { syncDeleteEvent } from "@/lib/google/calendar";
import type { ActionResult } from "./patients";
import type { DayStatus, NotificationType } from "@/lib/supabase/database.types";

/** Notify a patient by their patient-record id (in-app bell + web push). */
async function notifyPatientById(
  supabase: ReturnType<typeof createClient>,
  patientId: string,
  n: { type: NotificationType; title: string; body?: string; link?: string }
): Promise<void> {
  const { data } = await supabase
    .from("patients")
    .select("profile_id")
    .eq("id", patientId)
    .maybeSingle();
  if (data?.profile_id) {
    await notifyUser(supabase, { recipientId: data.profile_id, ...n });
  }
}

/* ---------------------------------------------------------------------------
 * ACCEPT a booking request → create/activate the patient + start a program.
 * ------------------------------------------------------------------------- */
export async function acceptRequestAndStartProgram(
  requestId: string
): Promise<
  ActionResult<{
    patientId: string;
    programId: string;
    whatsappPhone: string | null;
    whatsappMessage: string;
  }>
> {
  try {
    const session = await assertAdmin();
    const supabase = createClient();
    const admin = createAdminClient();

    const { data: req } = await supabase
      .from("appointment_requests")
      .select("*")
      .eq("id", requestId)
      .maybeSingle();
    if (!req) return { ok: false, error: "Request not found" };

    // Find an existing patient by email, else create one.
    let patientId: string | null = null;
    if (req.email) {
      const { data: existing } = await supabase
        .from("patients")
        .select("id")
        .eq("email", req.email)
        .maybeSingle();
      patientId = existing?.id ?? null;
    }
    if (!patientId) {
      const { data: created, error: cErr } = await supabase
        .from("patients")
        .insert({
          full_name: req.full_name,
          phone: req.phone,
          email: req.email,
          address: req.address,
          latitude: req.latitude,
          longitude: req.longitude,
          main_complaint: req.reason,
          accepted: true,
          treatment_status: "active",
          created_by: session.userId,
        })
        .select("id")
        .single();
      if (cErr) return { ok: false, error: cErr.message };
      patientId = created.id;
    } else {
      await supabase
        .from("patients")
        .update({ accepted: true, treatment_status: "active" })
        .eq("id", patientId);
    }

    // Link an existing login (auth user) with the same email, if any.
    if (req.email) {
      const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
      const user = list?.users.find(
        (u) => (u.email || "").toLowerCase() === req.email!.toLowerCase()
      );
      if (user) {
        await supabase.from("patients").update({ profile_id: user.id }).eq("id", patientId);
      }
    }

    if (!patientId) return { ok: false, error: "Could not resolve patient" };

    // Start the program at Day 1.
    const { data: program, error: pErr } = await supabase
      .from("treatment_programs")
      .insert({
        patient_id: patientId,
        request_id: requestId,
        status: "active",
        current_day: 1,
        created_by: session.userId,
      })
      .select("id")
      .single();
    if (pErr) return { ok: false, error: pErr.message };

    await supabase
      .from("appointment_requests")
      .update({ status: "scheduled", converted_patient_id: patientId })
      .eq("id", requestId);

    // Notify the patient (in-app + email).
    const { data: patient } = await supabase
      .from("patients")
      .select("profile_id, email, full_name, phone")
      .eq("id", patientId)
      .single();
    if (patient?.profile_id) {
      await notifyUser(supabase, {
        recipientId: patient.profile_id,
        type: "new_plan",
        title: "Your treatment program has started",
        body: "Khushboo has accepted your request. Log in to view your program.",
        link: "/portal",
      });
    }
    if (patient?.email) {
      await sendEmail({
        to: patient.email,
        subject: "Your physiotherapy program has started",
        html: `<p>Hi ${patient.full_name},</p><p>Your request has been accepted and your treatment program has started. Log in to your portal to view it.</p>`,
      });
    }

    revalidatePath("/admin/requests");
    revalidatePath(`/admin/patients/${patientId}`);
    return {
      ok: true,
      data: {
        patientId,
        programId: program.id,
        whatsappPhone: patient?.phone ?? null,
        whatsappMessage: `Hi ${patient?.full_name ?? ""}, great news — your physiotherapy program has started! Log in to your PhysioFlow portal to see your exercises and progress.`,
      },
    };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/* Start a program for an already-registered patient (no request). */
export async function startProgramForPatient(
  patientId: string
): Promise<ActionResult<{ programId: string }>> {
  try {
    const session = await assertAdmin();
    const supabase = createClient();
    await supabase.from("patients").update({ accepted: true }).eq("id", patientId);
    const { data: program, error } = await supabase
      .from("treatment_programs")
      .insert({ patient_id: patientId, status: "active", current_day: 1, created_by: session.userId })
      .select("id")
      .single();
    if (error) return { ok: false, error: error.message };
    await notifyPatientById(supabase, patientId, {
      type: "new_plan",
      title: "Your treatment program has started",
      body: "Your physiotherapy program is now active. Open the app to see your exercises.",
      link: "/portal",
    });
    revalidatePath(`/admin/patients/${patientId}`);
    return { ok: true, data: { programId: program.id } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/* Replace a program's daily exercise routine. */
const itemSchema = z.object({
  exercise_id: z.string().uuid(),
  sets: z.coerce.number().int().min(0).nullable().optional(),
  reps: z.coerce.number().int().min(0).nullable().optional(),
  duration: z.string().trim().nullable().optional(),
  frequency: z.string().trim().nullable().optional(),
  instructions: z.string().trim().nullable().optional(),
});

export async function setProgramExercises(
  programId: string,
  patientId: string,
  items: z.input<typeof itemSchema>[]
): Promise<ActionResult> {
  try {
    await assertAdmin();
    const parsed = z.array(itemSchema).safeParse(items);
    if (!parsed.success) return { ok: false, error: "Invalid exercises" };
    const supabase = createClient();
    await supabase.from("program_exercises").delete().eq("program_id", programId);
    if (parsed.data.length) {
      const rows = parsed.data.map((it, i) => ({
        program_id: programId,
        exercise_id: it.exercise_id,
        sets: it.sets ?? null,
        reps: it.reps ?? null,
        duration: it.duration || null,
        frequency: it.frequency || null,
        instructions: it.instructions || null,
        sort_order: i,
      }));
      const { error } = await supabase.from("program_exercises").insert(rows);
      if (error) return { ok: false, error: error.message };
    }
    await notifyPatientById(supabase, patientId, {
      type: "new_plan",
      title: "Your exercises were updated",
      body: "Khushboo updated your daily exercise routine. Open the app to view it.",
      link: "/portal/exercises",
    });
    revalidatePath(`/admin/patients/${patientId}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Normalise an HTML time input ("17:13" / "17:13:00") to "HH:MM"; else null. */
function cleanTime(v?: string | null): string | null {
  if (!v) return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(v.trim());
  if (!m) return null;
  const h = Math.min(23, Math.max(0, Number(m[1])));
  return `${String(h).padStart(2, "0")}:${m[2]}`;
}

/* Mark the current day Completed or Skipped, then advance to the next day.
 * Optional visit times (start/end clock time) are recorded on completed days. */
export async function markProgramDay(
  programId: string,
  patientId: string,
  status: DayStatus,
  notes?: string,
  times?: { startedAt?: string | null; endedAt?: string | null }
): Promise<ActionResult> {
  try {
    const session = await assertAdmin();
    const supabase = createClient();
    const { data: program } = await supabase
      .from("treatment_programs")
      .select("current_day, status")
      .eq("id", programId)
      .maybeSingle();
    if (!program) return { ok: false, error: "Program not found" };
    if (program.status !== "active") return { ok: false, error: "Program is not active" };

    // Times only make sense for a day that was actually attended.
    const startedAt = status === "completed" ? cleanTime(times?.startedAt) : null;
    const endedAt = status === "completed" ? cleanTime(times?.endedAt) : null;
    if (startedAt && endedAt && endedAt < startedAt) {
      return { ok: false, error: "End time must be after the start time." };
    }

    // Only one program day may be logged per calendar day (clinic timezone).
    // Prevents marking completed/skipped multiple times on the same date.
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const { count: loggedTodayCount } = await supabase
      .from("program_days")
      .select("id", { count: "exact", head: true })
      .eq("program_id", programId)
      .eq("performed_on", today);
    if ((loggedTodayCount ?? 0) > 0) {
      return {
        ok: false,
        error: "A day is already logged for this patient today. You can mark the next day tomorrow.",
      };
    }

    const { error } = await supabase.from("program_days").insert({
      program_id: programId,
      day_number: program.current_day,
      status,
      performed_on: today,
      started_at: startedAt,
      ended_at: endedAt,
      notes: notes || null,
      marked_by: session.userId,
    });
    if (error) return { ok: false, error: error.message };

    // Advance the day and clear any pending skip request.
    await supabase
      .from("treatment_programs")
      .update({
        current_day: program.current_day + 1,
        skip_requested_day: null,
        skip_request_note: null,
        skip_requested_at: null,
      })
      .eq("id", programId);

    // Notify the patient that their day was logged (in-app bell + push).
    const { data: patient } = await supabase
      .from("patients")
      .select("profile_id")
      .eq("id", patientId)
      .maybeSingle();
    if (patient?.profile_id) {
      const when =
        startedAt && endedAt ? ` (${startedAt}–${endedAt})` : "";
      await notifyUser(supabase, {
        recipientId: patient.profile_id,
        type: "system",
        title: status === "completed" ? "Session completed ✅" : "Day skipped",
        body:
          status === "completed"
            ? `Khushboo logged Day ${program.current_day} as completed${when}.`
            : `Day ${program.current_day} was marked as skipped.`,
        link: "/portal/plan",
      });
    }

    revalidatePath(`/admin/patients/${patientId}`);
    revalidatePath("/portal");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/* Mark the current day for MANY patients at once (today's rounds).
 * Each patient is processed independently; failures are reported per-patient
 * rather than aborting the whole batch. */
export async function markProgramDaysBulk(
  items: { programId: string; patientId: string }[],
  status: DayStatus,
  notes?: string
): Promise<{
  ok: boolean;
  completed: number;
  failed: { patientId: string; error: string }[];
}> {
  const failed: { patientId: string; error: string }[] = [];
  let completed = 0;
  for (const it of items) {
    const res = await markProgramDay(it.programId, it.patientId, status, notes);
    if (res.ok) completed += 1;
    else failed.push({ patientId: it.patientId, error: res.error ?? "Could not mark the day" });
  }
  revalidatePath("/admin/patients");
  return { ok: failed.length === 0, completed, failed };
}

/* PATIENT: request to skip a future date range (admin accepts/denies). */
export async function requestSkipDay(
  programId: string,
  from: string,
  to: string,
  note?: string
): Promise<ActionResult> {
  try {
    await assertPatient();
    const supabase = createClient();

    if (!from) return { ok: false, error: "Please pick a future date to skip." };
    const end = to || from;

    // The RPC validates the range + enforces a single pending request.
    const { error } = await supabase.rpc("request_skip_day", {
      p_program_id: programId,
      p_note: note ?? null,
      p_from: from,
      p_to: end,
    });
    if (error) return { ok: false, error: error.message };

    // The RPC writes the admin's in-app notification itself (bypassing app
    // code), so send the matching Web Push to the admin here.
    try {
      const admin = createAdminClient();
      const { data: prog } = await admin
        .from("treatment_programs")
        .select("patient_id")
        .eq("id", programId)
        .maybeSingle();
      const { data: adminRole } = await admin
        .from("user_roles")
        .select("user_id")
        .eq("role", "admin")
        .maybeSingle();
      if (prog && adminRole?.user_id) {
        const { data: pat } = await admin
          .from("patients")
          .select("full_name")
          .eq("id", prog.patient_id)
          .maybeSingle();
        const who = pat?.full_name ?? "A patient";
        const reason = (note ?? "").trim();
        const fmt = (d: string) =>
          new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
          });
        const when = end === from ? fmt(from) : `${fmt(from)} – ${fmt(end)}`;
        await sendPushToUser(adminRole.user_id, {
          title: "Skip requested",
          body: `${who} requested to skip ${when}.` + (reason ? ` Reason: ${reason}` : ""),
          url: `/admin/patients/${prog.patient_id}`,
        });
        // Email the admin too (reliable channel; mirrors new-appointment).
        const adminEmail = process.env.ADMIN_EMAIL;
        if (adminEmail) {
          await sendEmail({
            to: adminEmail,
            subject: `Skip requested — ${who}`,
            html:
              `<p>${who} requested to skip <strong>${when}</strong>.</p>` +
              (reason ? `<p><strong>Reason:</strong> ${reason}</p>` : "") +
              `<p>Open their profile in the admin app to Accept or Deny.</p>`,
          });
        }
      }
    } catch {
      /* best-effort — never fail the skip request over a notification */
    }

    revalidatePath("/portal");
    revalidatePath("/portal/exercises");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/* ADMIN: dismiss a pending skip request without logging the day. */
export async function dismissSkipRequest(
  programId: string,
  patientId: string
): Promise<ActionResult> {
  try {
    await assertAdmin();
    const supabase = createClient();
    const { error } = await supabase
      .from("treatment_programs")
      .update({
        skip_requested_day: null,
        skip_request_note: null,
        skip_requested_at: null,
        skip_requested_date: null,
      })
      .eq("id", programId);
    if (error) return { ok: false, error: error.message };
    await notifyPatientById(supabase, patientId, {
      type: "system",
      title: "Skip request declined",
      body: "Your request to skip a day wasn't approved. Please continue your program as planned.",
      link: "/portal/plan",
    });
    revalidatePath(`/admin/patients/${patientId}`);
    revalidatePath("/portal");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/* ADMIN: accept a patient's skip request — records the requested date as a
 * skipped day and advances the program. (Completed can only be marked today.) */
export async function acceptSkipRequest(
  programId: string,
  patientId: string
): Promise<ActionResult> {
  try {
    const session = await assertAdmin();
    const supabase = createClient();
    const { data: program } = await supabase
      .from("treatment_programs")
      .select("current_day, status, skip_requested_date, skip_requested_to")
      .eq("id", programId)
      .maybeSingle();
    if (!program) return { ok: false, error: "Program not found" };
    if (program.status !== "active") return { ok: false, error: "Program is not active" };
    if (!program.skip_requested_date) return { ok: false, error: "No pending skip request" };

    const from = program.skip_requested_date;
    const to = program.skip_requested_to ?? from;

    // Every date in the range → one skipped day in the history.
    const dates: string[] = [];
    const cur = new Date(`${from}T00:00:00`);
    const end = new Date(`${to}T00:00:00`);
    while (cur <= end && dates.length < 90) {
      dates.push(
        `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, "0")}-${String(
          cur.getDate()
        ).padStart(2, "0")}`
      );
      cur.setDate(cur.getDate() + 1);
    }

    const rows = dates.map((d, i) => ({
      program_id: programId,
      day_number: program.current_day + i,
      status: "skipped" as const,
      performed_on: d,
      marked_by: session.userId,
    }));
    const { error } = await supabase.from("program_days").insert(rows);
    if (error) return { ok: false, error: error.message };

    await supabase
      .from("treatment_programs")
      .update({
        current_day: program.current_day + dates.length,
        skip_requested_day: null,
        skip_request_note: null,
        skip_requested_at: null,
        skip_requested_date: null,
        skip_requested_to: null,
      })
      .eq("id", programId);

    // Remove this patient's scheduled appointments that fall on any skipped
    // date (match by the appointment's clinic-timezone calendar date, so it
    // works regardless of how the timestamp is stored).
    const skipSet = new Set(dates);
    const { data: scheduled } = await supabase
      .from("appointments")
      .select("id, starts_at, google_event_id")
      .eq("patient_id", patientId)
      .eq("status", "scheduled");
    const toRemove = ((scheduled as { id: string; starts_at: string; google_event_id: string | null }[]) ?? [])
      .filter((a) =>
        skipSet.has(
          new Date(a.starts_at).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
        )
      );
    for (const a of toRemove) {
      if (a.google_event_id) await syncDeleteEvent(a.google_event_id);
    }
    if (toRemove.length) {
      await supabase.from("appointments").delete().in("id", toRemove.map((a) => a.id));
    }

    const fmt = (d: string) =>
      new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    const when = to === from ? fmt(from) : `${fmt(from)} – ${fmt(to)}`;
    await notifyPatientById(supabase, patientId, {
      type: "system",
      title: "Skip approved",
      body: `Your request to skip ${when} was approved.`,
      link: "/portal/plan",
    });

    revalidatePath(`/admin/patients/${patientId}`);
    revalidatePath("/admin/planner");
    revalidatePath("/admin/appointments");
    revalidatePath("/portal");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/* Undo the most recent logged day. */
export async function undoLastDay(
  programId: string,
  patientId: string
): Promise<ActionResult> {
  try {
    await assertAdmin();
    const supabase = createClient();
    const { data: last } = await supabase
      .from("program_days")
      .select("id, day_number")
      .eq("program_id", programId)
      .order("day_number", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!last) return { ok: false, error: "No day to undo" };
    await supabase.from("program_days").delete().eq("id", last.id);
    await supabase
      .from("treatment_programs")
      .update({ current_day: last.day_number })
      .eq("id", programId);
    revalidatePath(`/admin/patients/${patientId}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function completeProgram(
  programId: string,
  patientId: string
): Promise<ActionResult> {
  try {
    await assertAdmin();
    const supabase = createClient();
    const { error } = await supabase
      .from("treatment_programs")
      .update({ status: "completed", completed_on: new Date().toISOString().slice(0, 10) })
      .eq("id", programId);
    if (error) return { ok: false, error: error.message };

    const { data: patient } = await supabase
      .from("patients")
      .select("profile_id, email, full_name, phone")
      .eq("id", patientId)
      .maybeSingle();
    if (patient?.profile_id) {
      await notifyUser(supabase, {
        recipientId: patient.profile_id,
        type: "system",
        title: "Program completed 🎉",
        body: "Your treatment program is complete. You can request a new program anytime.",
        link: "/portal",
      });
    }
    if (patient?.email) {
      await sendEmail({
        to: patient.email,
        subject: "Your physiotherapy program is complete 🎉",
        html: `<p>Hi ${patient.full_name},</p><p>Congratulations — you've completed your treatment program! You can request a new program from your portal whenever you'd like to continue.</p>`,
      });
    }
    revalidatePath(`/admin/patients/${patientId}`);
    revalidatePath("/portal");
    return {
      ok: true,
      data: {
        whatsappPhone: patient?.phone ?? null,
        whatsappMessage: `Hi ${patient?.full_name ?? ""}, congratulations on completing your physiotherapy program! 🎉 You can request a new program anytime from your portal.`,
      },
    };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/* PATIENT: request a new program (only when none is active). */
export async function requestNewProgram(): Promise<ActionResult> {
  try {
    const { patient } = await assertPatient();
    const supabase = createClient();

    const { count: active } = await supabase
      .from("treatment_programs")
      .select("id", { count: "exact", head: true })
      .eq("patient_id", patient.id)
      .eq("status", "active");
    if ((active ?? 0) > 0) {
      return { ok: false, error: "You already have an active program." };
    }

    const admin = createAdminClient();
    await admin.from("appointment_requests").insert({
      full_name: patient.full_name,
      phone: patient.phone,
      email: patient.email,
      reason: "Returning patient — requesting a new treatment program.",
      source: "portal",
    });

    const { data: adminRole } = await admin
      .from("user_roles")
      .select("user_id")
      .eq("role", "admin")
      .maybeSingle();
    if (adminRole?.user_id) {
      await notifyUser(admin, {
        recipientId: adminRole.user_id,
        type: "system",
        title: "Returning patient request",
        body: `${patient.full_name} requested a new treatment program.`,
        link: "/admin/requests",
      });
    }
    const adminEmail = process.env.ADMIN_EMAIL;
    if (adminEmail) {
      await sendEmail({
        to: adminEmail,
        subject: `New program request — ${patient.full_name}`,
        html: `<p>${patient.full_name} (returning patient) requested a new treatment program.</p>`,
      });
    }

    revalidatePath("/portal");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
