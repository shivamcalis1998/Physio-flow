import { z } from "zod";

const opt = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v && v.length ? v : null));

export const exerciseSchema = z.object({
  name: z.string().trim().min(2, "Name is required"),
  category: opt,
  description: opt,
  instructions: opt,
  target_muscles: opt,
  starting_position: opt,
  default_sets: z.preprocess(
    (v) => (v === "" || v == null ? null : Number(v)),
    z.number().int().min(0).max(99).nullable()
  ),
  default_reps: z.preprocess(
    (v) => (v === "" || v == null ? null : Number(v)),
    z.number().int().min(0).max(999).nullable()
  ),
  default_duration: opt,
  default_frequency: opt,
  precautions: opt,
  media_url: opt,
  media_type: z.enum(["none", "image", "video"]).default("none"),
  difficulty: z.enum(["beginner", "intermediate", "advanced"]).default("beginner"),
});

export type ExerciseInput = z.input<typeof exerciseSchema>;
