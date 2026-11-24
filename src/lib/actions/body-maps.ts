"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { assertAdmin } from "@/lib/auth";
import { REGIONS } from "@/lib/anatomy/data";
import { generateSummary } from "@/lib/anatomy/conditions";
import type { ActionResult } from "./patients";

const pointSchema = z.object({
  region: z.string().trim().min(1),
  side: z.enum(["left", "right", "central"]).default("central"),
  body_view: z.enum(["front", "back"]).default("front"),
  pain_score: z.coerce.number().int().min(0).max(10).nullable().optional(),
  pain_type: z.string().trim().max(120).nullable().optional(),
  note: z.string().trim().max(2000).nullable().optional(),
  pos_x: z.number().min(0).max(1).nullable().optional(),
  pos_y: z.number().min(0).max(1).nullable().optional(),
});

const assessmentSchema = z.object({
  summary: z.string().trim().max(2000).nullable().optional(),
  points: z.array(pointSchema).min(1, "Mark at least one region"),
});

export type BodyMapPointInput = z.input<typeof pointSchema>;

/** ADMIN: save a dated body-map assessment for a patient. */
export async function saveBodyMapAssessment(
  patientId: string,
  input: z.input<typeof assessmentSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await assertAdmin();
    const parsed = assessmentSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid data" };
    }
    const supabase = createClient();

    const { data: assessment, error: aErr } = await supabase
      .from("body_map_assessments")
      .insert({
        patient_id: patientId,
        summary: parsed.data.summary ?? null,
        created_by: session.userId,
      })
      .select("id")
      .single();
    if (aErr) return { ok: false, error: aErr.message };

    const rows = parsed.data.points.map((p) => ({
      assessment_id: assessment.id,
      region: p.region,
      side: p.side,
      body_view: p.body_view,
      pain_score: p.pain_score ?? null,
      pain_type: p.pain_type || null,
      note: p.note || null,
      pos_x: p.pos_x ?? null,
      pos_y: p.pos_y ?? null,
    }));
    const { error: pErr } = await supabase.from("body_map_points").insert(rows);
    if (pErr) {
      // Roll back the orphaned header so we don't leave an empty assessment.
      await supabase.from("body_map_assessments").delete().eq("id", assessment.id);
      return { ok: false, error: pErr.message };
    }

    revalidatePath(`/admin/patients/${patientId}`);
    return { ok: true, data: { id: assessment.id } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

const structureItemSchema = z.object({
  structure_id: z.string().trim().min(1),
  structure_name: z.string().trim().min(1),
  region: z.string().trim().min(1),
  side: z.enum(["left", "right", "central"]).default("central"),
  pain_score: z.coerce.number().int().min(0).max(10).nullable().optional(),
  pain_type: z.string().trim().max(60).nullable().optional(), // pain quality
  condition: z.string().trim().max(200).nullable().optional(), // condition id/name
});

const affectedSchema = z.object({
  summary: z.string().trim().max(2000).nullable().optional(),
  items: z.array(structureItemSchema).min(1, "Select at least one structure"),
});

/**
 * ADMIN: save a set of anatomy structures (picked in the Anatomy Explorer) as a
 * dated body-map assessment for a patient — their "condition" — so it shows on
 * the Body Map and portal without re-marking by hand.
 */
export async function saveAffectedStructures(
  patientId: string,
  input: z.input<typeof affectedSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await assertAdmin();
    const parsed = affectedSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid data" };
    }
    const supabase = createClient();

    const autoSummary = generateSummary(
      parsed.data.items.map((it) => ({
        structureName: it.structure_name,
        conditionId: it.condition ?? null,
        pain: it.pain_score ?? null,
        quality: it.pain_type ?? null,
      }))
    );

    const { data: assessment, error: aErr } = await supabase
      .from("body_map_assessments")
      .insert({
        patient_id: patientId,
        summary: parsed.data.summary || autoSummary || "Affected structures",
        created_by: session.userId,
      })
      .select("id")
      .single();
    if (aErr) return { ok: false, error: aErr.message };

    const rows = parsed.data.items.map((it) => {
      const meta = REGIONS.find((r) => r.id === it.region);
      return {
        assessment_id: assessment.id,
        region: it.region,
        side: it.side,
        body_view: meta?.side === "back" ? "back" : "front",
        pain_score: it.pain_score ?? null,
        pain_type: it.pain_type ?? null,
        condition: it.condition ?? null,
        structure_id: it.structure_id,
        structure_name: it.structure_name,
      };
    });
    const { error: pErr } = await supabase.from("body_map_points").insert(rows);
    if (pErr) {
      await supabase.from("body_map_assessments").delete().eq("id", assessment.id);
      return { ok: false, error: pErr.message };
    }

    revalidatePath(`/admin/patients/${patientId}`);
    return { ok: true, data: { id: assessment.id } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** ADMIN: delete a body-map assessment (points cascade). */
export async function deleteBodyMapAssessment(
  id: string,
  patientId: string
): Promise<ActionResult> {
  try {
    await assertAdmin();
    const supabase = createClient();
    const { error } = await supabase.from("body_map_assessments").delete().eq("id", id);
    if (error) return { ok: false, error: error.message };
    revalidatePath(`/admin/patients/${patientId}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
