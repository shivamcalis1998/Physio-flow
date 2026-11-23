import { z } from "zod";

export const progressSchema = z.object({
  patient_id: z.string().uuid(),
  recorded_on: z.string().min(1, "Date is required"),
  metric: z.enum([
    "pain",
    "rom",
    "strength",
    "balance",
    "mobility",
    "walking",
    "function",
  ]),
  value: z.coerce.number().min(0, "Enter a value"),
  unit: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length ? v : null)),
  notes: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length ? v : null)),
});

export type ProgressInput = z.input<typeof progressSchema>;
