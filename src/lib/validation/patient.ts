import { z } from "zod";

const optionalString = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v && v.length ? v : null));

export const patientSchema = z.object({
  full_name: z.string().trim().min(2, "Name is required"),
  date_of_birth: z
    .string()
    .optional()
    .transform((v) => (v && v.length ? v : null)),
  gender: optionalString,
  phone: optionalString,
  email: z
    .string()
    .trim()
    .email("Enter a valid email")
    .optional()
    .or(z.literal(""))
    .transform((v) => (v && v.length ? v : null)),
  address: optionalString,
  emergency_contact_name: optionalString,
  emergency_contact_phone: optionalString,
  medical_history: optionalString,
  previous_surgeries: optionalString,
  previous_injuries: optionalString,
  diagnosis: optionalString,
  main_complaint: optionalString,
  pain_location: optionalString,
  initial_pain_score: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().int().min(0).max(10).nullable()
  ),
  planned_sessions: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().int().min(0).max(999).nullable()
  ),
  day_rate: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().min(0).nullable()
  ),
  treatment_status: z
    .enum(["active", "inactive", "completed", "archived"])
    .default("active"),
});

export type PatientInput = z.input<typeof patientSchema>;
export type PatientValues = z.output<typeof patientSchema>;
