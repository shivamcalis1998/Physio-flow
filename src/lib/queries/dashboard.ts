import "server-only";
import { createClient } from "@/lib/supabase/server";
import { startOfDay, endOfDay, addDays } from "@/lib/utils";
import type { Appointment, Patient, Reminder } from "@/lib/supabase/database.types";

export interface DashboardData {
  stats: {
    totalPatients: number;
    activePatients: number;
    newPatients: number;
    todaysAppointments: number;
    completedToday: number;
    pendingToday: number;
    missedThisWeek: number;
    followUpsDue: number;
    needsAttention: number;
  };
  todaysTimeline: (Appointment & { patient: Pick<Patient, "id" | "full_name" | "patient_code"> | null })[];
  upcoming: (Appointment & { patient: Pick<Patient, "id" | "full_name"> | null })[];
  followUps: Reminder[];
  recentPatients: Patient[];
}

async function count(
  promise: PromiseLike<{ count: number | null }>
): Promise<number> {
  const { count } = await promise;
  return count ?? 0;
}

export async function getDashboardData(): Promise<DashboardData> {
  const supabase = createClient();
  const now = new Date();
  const todayStart = startOfDay(now).toISOString();
  const todayEnd = endOfDay(now).toISOString();
  const weekAgo = addDays(startOfDay(now), -7).toISOString();
  const monthAgo = addDays(startOfDay(now), -30).toISOString().slice(0, 10);

  const [
    totalPatients,
    activePatients,
    newPatients,
    todaysAppointments,
    completedToday,
    pendingToday,
    missedThisWeek,
    followUpsDue,
  ] = await Promise.all([
    count(
      supabase.from("patients").select("id", { count: "exact", head: true }).neq("treatment_status", "archived")
    ),
    count(
      supabase.from("patients").select("id", { count: "exact", head: true }).eq("treatment_status", "active")
    ),
    count(
      supabase
        .from("patients")
        .select("id", { count: "exact", head: true })
        .gte("registration_date", monthAgo)
    ),
    count(
      supabase
        .from("appointments")
        .select("id", { count: "exact", head: true })
        .gte("starts_at", todayStart)
        .lte("starts_at", todayEnd)
    ),
    count(
      supabase
        .from("appointments")
        .select("id", { count: "exact", head: true })
        .eq("status", "completed")
        .gte("starts_at", todayStart)
        .lte("starts_at", todayEnd)
    ),
    count(
      supabase
        .from("appointments")
        .select("id", { count: "exact", head: true })
        .eq("status", "scheduled")
        .gte("starts_at", todayStart)
        .lte("starts_at", todayEnd)
    ),
    count(
      supabase
        .from("appointments")
        .select("id", { count: "exact", head: true })
        .eq("status", "missed")
        .gte("starts_at", weekAgo)
    ),
    count(
      supabase
        .from("reminders")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending")
        .lte("due_at", todayEnd)
    ),
  ]);

  const [{ data: timeline }, { data: upcoming }, { data: followUps }, { data: recent }] =
    await Promise.all([
      supabase
        .from("appointments")
        .select("*, patient:patients(id, full_name, patient_code)")
        .gte("starts_at", todayStart)
        .lte("starts_at", todayEnd)
        .order("starts_at", { ascending: true }),
      supabase
        .from("appointments")
        .select("*, patient:patients(id, full_name)")
        .gt("starts_at", todayEnd)
        .eq("status", "scheduled")
        .order("starts_at", { ascending: true })
        .limit(5),
      supabase
        .from("reminders")
        .select("*")
        .eq("status", "pending")
        .order("due_at", { ascending: true, nullsFirst: false })
        .limit(6),
      supabase
        .from("patients")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(5),
    ]);

  // "Needs attention": patients flagged pending in reminders of attention types.
  const needsAttention = await count(
    supabase
      .from("reminders")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending")
      .in("type", ["missed", "inactivity", "reassessment"])
  );

  return {
    stats: {
      totalPatients,
      activePatients,
      newPatients,
      todaysAppointments,
      completedToday,
      pendingToday,
      missedThisWeek,
      followUpsDue,
      needsAttention,
    },
    todaysTimeline: (timeline as DashboardData["todaysTimeline"]) ?? [],
    upcoming: (upcoming as DashboardData["upcoming"]) ?? [],
    followUps: (followUps as Reminder[]) ?? [],
    recentPatients: (recent as Patient[]) ?? [],
  };
}
