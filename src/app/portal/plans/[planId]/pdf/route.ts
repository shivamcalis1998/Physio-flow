import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { assertPatient } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getPracticeInfo } from "@/lib/queries/practice";
import { PrescriptionDocument } from "@/lib/pdf/documents";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { planId: string } }) {
  let patientId: string;
  let patientInfo: { full_name: string; patient_code: string | null; date_of_birth: string | null; diagnosis: string | null };
  try {
    const { patient } = await assertPatient();
    patientId = patient.id;
    patientInfo = {
      full_name: patient.full_name,
      patient_code: patient.patient_code,
      date_of_birth: patient.date_of_birth,
      diagnosis: patient.diagnosis,
    };
  } catch {
    return new NextResponse("Not authorized", { status: 403 });
  }

  const supabase = createClient();
  // RLS also enforces ownership + published; we double-check here.
  const { data: plan } = await supabase
    .from("patient_exercise_plans")
    .select("*, items:exercise_plan_items(*, exercise:exercise_library(name))")
    .eq("id", params.planId)
    .eq("patient_id", patientId)
    .eq("published", true)
    .maybeSingle();

  if (!plan) return new NextResponse("Plan not found", { status: 404 });
  const p = plan as any;
  const practice = await getPracticeInfo();

  const buffer = await renderToBuffer(
    PrescriptionDocument({
      practice,
      patient: patientInfo,
      planTitle: p.title,
      planNotes: p.notes ?? null,
      startDate: p.start_date ?? null,
      endDate: p.end_date ?? null,
      items: (p.items ?? [])
        .sort((a: any, b: any) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
        .map((it: any) => ({
          name: it.exercise?.name ?? "Exercise",
          sets: it.sets ?? null,
          reps: it.reps ?? null,
          duration: it.duration ?? null,
          frequency: it.frequency ?? null,
          instructions: it.instructions ?? null,
        })),
    })
  );

  return new NextResponse(buffer as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="my-exercises.pdf"`,
    },
  });
}
