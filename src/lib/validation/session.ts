import { z } from "zod";

const opt = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v && v.length ? v : null));

export const sessionSchema = z.object({
  patient_id: z.string().uuid(),
  appointment_id: z
    .string()
    .uuid()
    .optional()
    .or(z.literal(""))
    .transform((v) => (v && v.length ? v : null)),
  session_date: z.string().min(1, "Session date is required"),
  subjective: opt,
  objective: opt,
  pain_score: z
    .union([z.coerce.number().int().min(0).max(10), z.literal("")])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
  rom: opt,
  muscle_strength: opt,
  exercises_performed: opt,
  sets_reps: opt,
  manual_therapy: opt,
  modalities: opt,
  patient_response: opt,
  observations: opt,
  improvements: opt,
  next_plan: opt,
});

export type SessionInput = z.input<typeof sessionSchema>;
