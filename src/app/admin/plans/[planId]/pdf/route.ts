import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getPracticeInfo } from "@/lib/queries/practice";
import { PrescriptionDocument } from "@/lib/pdf/documents";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: { planId: string } }
) {
  const session = await getSession();
  if (!session || session.role !== "admin") {
    return new NextResponse("Not authorized", { status: 403 });
  }

  const supabase = createClient();
  const { data: plan } = await supabase
    .from("patient_exercise_plans")
    .select(
      "*, patient:patients(full_name, patient_code, date_of_birth, diagnosis), items:exercise_plan_items(*, exercise:exercise_library(name))"
    )
    .eq("id", params.planId)
    .maybeSingle();

  if (!plan) return new NextResponse("Plan not found", { status: 404 });

  const practice = await getPracticeInfo();
  const p = plan as any;

  const buffer = await renderToBuffer(
    PrescriptionDocument({
      practice,
      patient: {
        full_name: p.patient?.full_name ?? "Patient",
        patient_code: p.patient?.patient_code ?? null,
        date_of_birth: p.patient?.date_of_birth ?? null,
        diagnosis: p.patient?.diagnosis ?? null,
      },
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
      "Content-Disposition": `inline; filename="prescription-${p.patient?.patient_code ?? "plan"}.pdf"`,
    },
  });
}
