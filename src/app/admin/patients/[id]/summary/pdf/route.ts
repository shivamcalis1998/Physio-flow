import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getPracticeInfo } from "@/lib/queries/practice";
import {
  TreatmentSummaryDocument,
  type ProgressPoint,
  type AffectedAssessment,
} from "@/lib/pdf/documents";
import { METRIC_LABEL } from "@/lib/utils";
import { REGION_LABEL } from "@/lib/anatomy/data";
import { pdfHeaders } from "@/lib/pdf/response";
import type { BodyRegion } from "@/lib/anatomy/types";
import type {
  Patient,
  TreatmentSession,
  ProgressRecord,
  BodyMapPoint,
} from "@/lib/supabase/database.types";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const session = await getSession();
  if (!session || session.role !== "admin") {
    return new NextResponse("Not authorized", { status: 403 });
  }

  const supabase = createClient();
  const [
    { data: patient },
    { data: sessions },
    { data: progress },
    { count: missed },
    { data: bodyMaps },
  ] = await Promise.all([
    supabase.from("patients").select("*").eq("id", params.id).maybeSingle(),
    supabase
      .from("treatment_sessions")
      .select("*")
      .eq("patient_id", params.id)
      .order("session_date", { ascending: true }),
    supabase
      .from("progress_records")
      .select("*")
      .eq("patient_id", params.id)
      .order("recorded_on", { ascending: true }),
    supabase
      .from("appointments")
      .select("id", { count: "exact", head: true })
      .eq("patient_id", params.id)
      .eq("status", "missed"),
    supabase
      .from("body_map_assessments")
      .select("assessment_date, summary, points:body_map_points(*)")
      .eq("patient_id", params.id)
      .order("assessment_date", { ascending: false })
      .limit(50),
  ]);

  if (!patient) return new NextResponse("Patient not found", { status: 404 });
  const p = patient as Patient;
  const sessionList = (sessions as TreatmentSession[]) ?? [];
  const progressList = (progress as ProgressRecord[]) ?? [];

  // Build first/last/count per metric from ACTUAL recorded values only.
  const byMetric = new Map<string, ProgressRecord[]>();
  for (const r of progressList) {
    const arr = byMetric.get(r.metric) ?? [];
    arr.push(r);
    byMetric.set(r.metric, arr);
  }
  const progressPoints: ProgressPoint[] = Array.from(byMetric.entries()).map(
    ([metric, rows]) => ({
      metric: METRIC_LABEL[metric] ?? metric,
      first: rows[0] ? Number(rows[0].value) : null,
      last: rows[rows.length - 1] ? Number(rows[rows.length - 1].value) : null,
      recorded: rows.length,
    })
  );

  const mapRows = (bodyMaps as unknown as {
    assessment_date: string;
    summary: string | null;
    points: BodyMapPoint[];
  }[] | null) ?? [];
  const assessments: AffectedAssessment[] = mapRows.map((m) => ({
    date: m.assessment_date,
    summary: m.summary,
    areas: (m.points ?? []).map((pt) => ({
      label: REGION_LABEL[pt.region as BodyRegion] ?? pt.region,
      side: pt.side,
      pain: pt.pain_score,
      note: pt.structure_name ? `${pt.structure_name}${pt.note ? ` — ${pt.note}` : ""}` : pt.note,
    })),
  }));

  const practice = await getPracticeInfo();

  const buffer = await renderToBuffer(
    TreatmentSummaryDocument({
      practice,
      patient: {
        full_name: p.full_name,
        patient_code: p.patient_code,
        date_of_birth: p.date_of_birth,
        diagnosis: p.diagnosis,
        main_complaint: p.main_complaint,
        initial_pain_score: p.initial_pain_score,
        registration_date: p.registration_date,
      },
      stats: {
        planned: p.planned_sessions ?? 0,
        completed: sessionList.length,
        missed: missed ?? 0,
      },
      sessions: sessionList
        .slice()
        .reverse()
        .map((s) => ({
          session_date: s.session_date,
          session_number: s.session_number,
          pain_score: s.pain_score,
          subjective: s.subjective,
          objective: s.objective,
          next_plan: s.next_plan,
        })),
      progress: progressPoints,
      assessments,
    })
  );

  return new NextResponse(buffer as unknown as BodyInit, {
    headers: pdfHeaders(req, `summary-${p.patient_code ?? "patient"}.pdf`),
  });
}
