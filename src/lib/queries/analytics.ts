import "server-only";
import { createClient } from "@/lib/supabase/server";
import { addDays, startOfDay, toDateInput, isSameDay } from "@/lib/utils";

export interface Analytics {
  apptsByDay: { date: string; count: number }[];
  statusBreakdown: { status: string; count: number }[];
  patientsByStatus: { status: string; count: number }[];
  topDiagnoses: { diagnosis: string; count: number }[];
  completionRate: number; // % of past appointments completed
}

const STATUS_LABEL: Record<string, string> = {
  scheduled: "Scheduled",
  completed: "Completed",
  cancelled: "Cancelled",
  missed: "Missed",
  rescheduled: "Rescheduled",
};
const TREAT_LABEL: Record<string, string> = {
  active: "Active",
  inactive: "Inactive",
  completed: "Completed",
  archived: "Archived",
};

export async function getAnalytics(): Promise<Analytics> {
  const supabase = createClient();
  const now = new Date();
  const from30 = addDays(startOfDay(now), -30).toISOString();

  const [{ data: appts }, { data: patients }] = await Promise.all([
    supabase
      .from("appointments")
      .select("starts_at, status")
      .gte("starts_at", from30),
    supabase.from("patients").select("treatment_status, diagnosis"),
  ]);

  const apptRows = (appts as { starts_at: string; status: string }[]) ?? [];
  const patientRows =
    (patients as { treatment_status: string; diagnosis: string | null }[]) ?? [];

  // Appointments per day (last 14 days)
  const days = Array.from({ length: 14 }, (_, i) => addDays(startOfDay(now), -13 + i));
  const apptsByDay = days.map((d) => ({
    date: toDateInput(d).slice(5), // MM-DD
    count: apptRows.filter((a) => isSameDay(new Date(a.starts_at), d)).length,
  }));

  // Status breakdown (last 30 days)
  const statusMap = new Map<string, number>();
  for (const a of apptRows) statusMap.set(a.status, (statusMap.get(a.status) ?? 0) + 1);
  const statusBreakdown = Array.from(statusMap.entries()).map(([status, count]) => ({
    status: STATUS_LABEL[status] ?? status,
    count,
  }));

  // Completion rate among past appointments
  const past = apptRows.filter((a) => new Date(a.starts_at) < now);
  const completed = past.filter((a) => a.status === "completed").length;
  const completionRate = past.length ? Math.round((completed / past.length) * 100) : 0;

  // Patients by treatment status (exclude archived from the chart)
  const psMap = new Map<string, number>();
  for (const p of patientRows) {
    if (p.treatment_status === "archived") continue;
    psMap.set(p.treatment_status, (psMap.get(p.treatment_status) ?? 0) + 1);
  }
  const patientsByStatus = Array.from(psMap.entries()).map(([status, count]) => ({
    status: TREAT_LABEL[status] ?? status,
    count,
  }));

  // Top diagnoses
  const diagMap = new Map<string, number>();
  for (const p of patientRows) {
    if (p.treatment_status === "archived") continue;
    const d = (p.diagnosis ?? "").trim();
    if (!d) continue;
    diagMap.set(d, (diagMap.get(d) ?? 0) + 1);
  }
  const topDiagnoses = Array.from(diagMap.entries())
    .map(([diagnosis, count]) => ({ diagnosis, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  return {
    apptsByDay,
    statusBreakdown,
    patientsByStatus,
    topDiagnoses,
    completionRate,
  };
}
