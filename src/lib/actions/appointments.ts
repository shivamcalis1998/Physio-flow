"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { assertAdmin } from "@/lib/auth";
import {
  appointmentSchema,
  toTimestamps,
  type AppointmentInput,
} from "@/lib/validation/appointment";
import {
  syncCreateEvent,
  syncUpdateEvent,
  syncDeleteEvent,
} from "@/lib/google/calendar";
import type { ActionResult } from "./patients";
import type { AppointmentStatus } from "@/lib/supabase/database.types";

async function patientName(
  supabase: ReturnType<typeof createClient>,
  patientId: string
): Promise<string> {
  const { data } = await supabase
    .from("patients")
    .select("full_name")
    .eq("id", patientId)
    .maybeSingle();
  return data?.full_name ?? "Patient";
}

const OVERLAP_MESSAGE =
  "That time overlaps another scheduled appointment. Please pick a different slot.";

function isOverlap(message: string) {
  return (
    message.includes("appointments_no_overlap") ||
    message.toLowerCase().includes("exclusion") ||
    message.includes("23P01")
  );
}

export async function createAppointment(input: AppointmentInput): Promise<ActionResult> {
  try {
    const session = await assertAdmin();
    const parsed = appointmentSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid data" };
    }
    const { date, start_time, duration, ...rest } = parsed.data;
    const { starts_at, ends_at } = toTimestamps(date, start_time, duration);

    const supabase = createClient();
    const { data: inserted, error } = await supabase
      .from("appointments")
      .insert({
        patient_id: rest.patient_id,
        type: rest.type,
        status: rest.status,
        notes: rest.notes,
        starts_at,
        ends_at,
        created_by: session.userId,
      })
      .select("id")
      .single();
    if (error) {
      return { ok: false, error: isOverlap(error.message) ? OVERLAP_MESSAGE : error.message };
    }

    // Google Calendar sync (best-effort — never blocks the appointment).
    if (inserted && rest.status === "scheduled") {
      const eventId = await syncCreateEvent({
        patientName: await patientName(supabase, rest.patient_id),
        type: rest.type,
        notes: rest.notes,
        starts_at,
        ends_at,
      });
      if (eventId) {
        await supabase.from("appointments").update({ google_event_id: eventId }).eq("id", inserted.id);
      }
    }

    revalidatePath("/admin/appointments");
    revalidatePath("/admin/planner");
    revalidatePath("/admin");
    revalidatePath(`/admin/patients/${rest.patient_id}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function updateAppointment(
  id: string,
  input: AppointmentInput
): Promise<ActionResult> {
  try {
    await assertAdmin();
    const parsed = appointmentSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid data" };
    }
    const { date, start_time, duration, ...rest } = parsed.data;
    const { starts_at, ends_at } = toTimestamps(date, start_time, duration);
    const supabase = createClient();
    const { error } = await supabase
      .from("appointments")
      .update({
        patient_id: rest.patient_id,
        type: rest.type,
        status: rest.status,
        notes: rest.notes,
        starts_at,
        ends_at,
      })
      .eq("id", id);
    if (error) {
      return { ok: false, error: isOverlap(error.message) ? OVERLAP_MESSAGE : error.message };
    }

    // Calendar sync: update the event, or create one if missing / remove if cancelled.
    const { data: appt } = await supabase
      .from("appointments")
      .select("google_event_id")
      .eq("id", id)
      .maybeSingle();
    const sync = {
      patientName: await patientName(supabase, rest.patient_id),
      type: rest.type,
      notes: rest.notes,
      starts_at,
      ends_at,
    };
    if (rest.status === "cancelled" || rest.status === "missed") {
      if (appt?.google_event_id) {
        await syncDeleteEvent(appt.google_event_id);
        await supabase.from("appointments").update({ google_event_id: null }).eq("id", id);
      }
    } else if (appt?.google_event_id) {
      await syncUpdateEvent(appt.google_event_id, sync);
    } else {
      const eventId = await syncCreateEvent(sync);
      if (eventId) await supabase.from("appointments").update({ google_event_id: eventId }).eq("id", id);
    }

    revalidatePath("/admin/appointments");
    revalidatePath("/admin/planner");
    revalidatePath(`/admin/patients/${rest.patient_id}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function setAppointmentStatus(
  id: string,
  status: AppointmentStatus
): Promise<ActionResult> {
  try {
    await assertAdmin();
    const supabase = createClient();
    const { error } = await supabase
      .from("appointments")
      .update({ status })
      .eq("id", id);
    if (error) {
      return { ok: false, error: isOverlap(error.message) ? OVERLAP_MESSAGE : error.message };
    }

    // Remove the calendar event if the visit is cancelled or missed.
    if (status === "cancelled" || status === "missed") {
      const { data: appt } = await supabase
        .from("appointments")
        .select("google_event_id")
        .eq("id", id)
        .maybeSingle();
      if (appt?.google_event_id) {
        await syncDeleteEvent(appt.google_event_id);
        await supabase.from("appointments").update({ google_event_id: null }).eq("id", id);
      }
    }

    revalidatePath("/admin/appointments");
    revalidatePath("/admin/planner");
    revalidatePath("/admin");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/**
 * Morning scheduling: create timed appointments for several patients at once.
 * Each entry has its own time. Overlaps are reported, not silently dropped.
 */
export async function scheduleDay(
  date: string,
  items: {
    patient_id: string;
    start_time: string;
    duration: number;
    type: AppointmentInput["type"];
  }[]
): Promise<ActionResult<{ created: number; failed: { patient_id: string; reason: string }[] }>> {
  try {
    const session = await assertAdmin();
    if (!date) return { ok: false, error: "Pick a date" };
    if (!items.length) return { ok: false, error: "Select at least one patient" };

    const supabase = createClient();
    let created = 0;
    const failed: { patient_id: string; reason: string }[] = [];

    for (const it of items) {
      if (!it.start_time) {
        failed.push({ patient_id: it.patient_id, reason: "No time set" });
        continue;
      }
      const { starts_at, ends_at } = toTimestamps(date, it.start_time, it.duration || 45);
      const { data: ins, error } = await supabase
        .from("appointments")
        .insert({
          patient_id: it.patient_id,
          type: it.type ?? "treatment",
          status: "scheduled",
          starts_at,
          ends_at,
          created_by: session.userId,
        })
        .select("id")
        .single();
      if (error) {
        failed.push({
          patient_id: it.patient_id,
          reason: isOverlap(error.message) ? "Time overlaps another appointment" : error.message,
        });
      } else {
        created += 1;
        const eventId = await syncCreateEvent({
          patientName: await patientName(supabase, it.patient_id),
          type: it.type ?? "treatment",
          notes: null,
          starts_at,
          ends_at,
        });
        if (eventId && ins) {
          await supabase.from("appointments").update({ google_event_id: eventId }).eq("id", ins.id);
        }
      }
    }

    revalidatePath("/admin/planner");
    revalidatePath("/admin/appointments");
    revalidatePath("/admin");
    return { ok: true, data: { created, failed } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function deleteAppointment(id: string): Promise<ActionResult> {
  try {
    await assertAdmin();
    const supabase = createClient();
    // Remove the calendar event first (best-effort).
    const { data: appt } = await supabase
      .from("appointments")
      .select("google_event_id")
      .eq("id", id)
      .maybeSingle();
    if (appt?.google_event_id) await syncDeleteEvent(appt.google_event_id);

    const { error } = await supabase.from("appointments").delete().eq("id", id);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/admin/appointments");
    revalidatePath("/admin/planner");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
