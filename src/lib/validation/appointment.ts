import { z } from "zod";

export const appointmentSchema = z.object({
  patient_id: z.string().uuid("Select a patient"),
  date: z.string().min(1, "Date is required"),
  start_time: z.string().min(1, "Start time is required"),
  duration: z.coerce.number().int().min(5).max(480).default(45),
  type: z
    .enum(["initial_assessment", "follow_up", "treatment", "review", "teleconsult"])
    .default("treatment"),
  status: z
    .enum(["scheduled", "completed", "cancelled", "missed", "rescheduled"])
    .default("scheduled"),
  notes: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length ? v : null)),
});

export type AppointmentInput = z.input<typeof appointmentSchema>;

/** Build ISO start/end from local date + time + duration. */
export function toTimestamps(date: string, start_time: string, duration: number) {
  const start = new Date(`${date}T${start_time}`);
  const end = new Date(start.getTime() + duration * 60000);
  return { starts_at: start.toISOString(), ends_at: end.toISOString() };
}
