import "server-only";
import { renderToBuffer } from "@react-pdf/renderer";
import { createClient } from "@/lib/supabase/server";
import { getPracticeInfo } from "@/lib/queries/practice";
import {
  TreatmentSummaryDocument,
  PeriodReportDocument,
  FullReportDocument,
  type ProgressPoint,
  type PeriodDay,
  type AffectedAssessment,
  type ReportInclude,
} from "./documents";
import { METRIC_LABEL } from "@/lib/utils";
import { REGION_LABEL } from "@/lib/anatomy/data";
import type { BodyRegion } from "@/lib/anatomy/types";
import type {
  Patient,
  TreatmentSession,
  ProgressRecord,
  BodyMapPoint,
} from "@/lib/supabase/database.types";

export interface GeneratedPdf {
  buffer: Buffer;
  patient: Patient;
  filename: string;
}

/** Build a patient's treatment-summary PDF from their actual recorded data. */
export async function generateTreatmentSummary(
  patientId: string
): Promise<GeneratedPdf | null> {
  const supabase = createClient();
  const [
    { data: patient },
    { data: sessions },
    { data: progress },
    { count: missed },
    { data: bodyMaps },
  ] = await Promise.all([
    supabase.from("patients").select("*").eq("id", patientId).maybeSingle(),
    supabase
      .from("treatment_sessions")
      .select("*")
      .eq("patient_id", patientId)
      .order("session_date", { ascending: true }),
    supabase
      .from("progress_records")
      .select("*")
      .eq("patient_id", patientId)
      .order("recorded_on", { ascending: true }),
    supabase
      .from("appointments")
      .select("id", { count: "exact", head: true })
      .eq("patient_id", patientId)
      .eq("status", "missed"),
    supabase
      .from("body_map_assessments")
      .select("assessment_date, summary, points:body_map_points(*)")
      .eq("patient_id", patientId)
      .order("assessment_date", { ascending: false })
      .limit(50),
  ]);

  if (!patient) return null;
  const p = patient as Patient;
  const sessionList = (sessions as TreatmentSession[]) ?? [];
  const progressList = (progress as ProgressRecord[]) ?? [];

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

  return {
    buffer: buffer as Buffer,
    patient: p,
    filename: `summary-${p.patient_code ?? "patient"}.pdf`,
  };
}

/** Build a period/billing report: days covered + exercises + payment total. */
export async function generatePeriodReport(
  patientId: string,
  from: string,
  to: string,
  ratePerDay: number
): Promise<GeneratedPdf | null> {
  const supabase = createClient();
  const { data: patient } = await supabase
    .from("patients")
    .select("*")
    .eq("id", patientId)
    .maybeSingle();
  if (!patient) return null;
  const p = patient as Patient;

  const { data: programs } = await supabase
    .from("treatment_programs")
    .select("id")
    .eq("patient_id", patientId);
  const programIds = (programs ?? []).map((x) => x.id);

  let days: PeriodDay[] = [];
  let exerciseNames: string[] = [];
  if (programIds.length) {
    const [{ data: dayRows }, { data: exRows }] = await Promise.all([
      supabase
        .from("program_days")
        .select("day_number, performed_on, status, started_at, ended_at")
        .in("program_id", programIds)
        .gte("performed_on", from)
        .lte("performed_on", to)
        .order("performed_on", { ascending: true }),
      supabase
        .from("program_exercises")
        .select("exercise:exercise_library(name)")
        .in("program_id", programIds),
    ]);
    days = ((dayRows as PeriodDay[]) ?? []).map((d) => ({
      day_number: d.day_number,
      performed_on: d.performed_on,
      status: d.status,
      started_at: d.started_at ?? null,
      ended_at: d.ended_at ?? null,
    }));
    exerciseNames = Array.from(
      new Set(
        ((exRows as unknown as { exercise: { name: string } | null }[]) ?? [])
          .map((r) => r.exercise?.name)
          .filter(Boolean) as string[]
      )
    );
  }

  const completed = days.filter((d) => d.status === "completed").length;
  const skipped = days.filter((d) => d.status === "skipped").length;
  const rate = Number.isFinite(ratePerDay) ? ratePerDay : 0;

  const practice = await getPracticeInfo();
  const buffer = await renderToBuffer(
    PeriodReportDocument({
      practice,
      patient: {
        full_name: p.full_name,
        patient_code: p.patient_code,
        date_of_birth: p.date_of_birth,
        diagnosis: p.diagnosis,
      },
      from,
      to,
      diagnosis: p.diagnosis,
      exercises: exerciseNames,
      days,
      summary: {
        covered: days.length,
        completed,
        skipped,
        billableDays: completed,
        rate,
        total: completed * rate,
      },
    })
  );

  return {
    buffer: buffer as Buffer,
    patient: p,
    filename: `report-${p.patient_code ?? "patient"}-${from}_to_${to}.pdf`,
  };
}

/**
 * Build ONE combined report PDF in the order: Bill → Sessions → Assessment →
 * Summary. Pulls billing (program days in range), session history, body-map
 * assessments and progress all together.
 */
export async function generateFullReport(
  patientId: string,
  from: string,
  to: string,
  ratePerDay: number,
  include: ReportInclude = { bill: true, assessment: true, summary: true }
): Promise<GeneratedPdf | null> {
  const supabase = createClient();
  const [
    { data: patient },
    { data: sessions },
    { data: progress },
    { count: missed },
    { data: bodyMaps },
    { data: programs },
  ] = await Promise.all([
    supabase.from("patients").select("*").eq("id", patientId).maybeSingle(),
    supabase
      .from("treatment_sessions")
      .select("*")
      .eq("patient_id", patientId)
      .gte("session_date", from)
      .lte("session_date", to)
      .order("session_date", { ascending: true }),
    supabase
      .from("progress_records")
      .select("*")
      .eq("patient_id", patientId)
      .gte("recorded_on", from)
      .lte("recorded_on", to)
      .order("recorded_on", { ascending: true }),
    supabase
      .from("appointments")
      .select("id", { count: "exact", head: true })
      .eq("patient_id", patientId)
      .eq("status", "missed"),
    supabase
      .from("body_map_assessments")
      .select("assessment_date, summary, points:body_map_points(*)")
      .eq("patient_id", patientId)
      .gte("assessment_date", from)
      .lte("assessment_date", to)
      .order("assessment_date", { ascending: false })
      .limit(50),
    supabase.from("treatment_programs").select("id").eq("patient_id", patientId),
  ]);

  if (!patient) return null;
  const p = patient as Patient;
  const sessionList = (sessions as TreatmentSession[]) ?? [];
  const progressList = (progress as ProgressRecord[]) ?? [];

  // Progress points (first/last/count per metric).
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

  // Body-map assessments.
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

  // Billing (program days in range) + exercises.
  const programIds = ((programs as { id: string }[]) ?? []).map((x) => x.id);
  let days: PeriodDay[] = [];
  let exerciseNames: string[] = [];
  if (programIds.length) {
    const [{ data: dayRows }, { data: exRows }] = await Promise.all([
      supabase
        .from("program_days")
        .select("day_number, performed_on, status, started_at, ended_at")
        .in("program_id", programIds)
        .gte("performed_on", from)
        .lte("performed_on", to)
        .order("performed_on", { ascending: true }),
      supabase
        .from("program_exercises")
        .select("exercise:exercise_library(name)")
        .in("program_id", programIds),
    ]);
    days = ((dayRows as PeriodDay[]) ?? []).map((d) => ({
      day_number: d.day_number,
      performed_on: d.performed_on,
      status: d.status,
      started_at: d.started_at ?? null,
      ended_at: d.ended_at ?? null,
    }));
    exerciseNames = Array.from(
      new Set(
        ((exRows as unknown as { exercise: { name: string } | null }[]) ?? [])
          .map((r) => r.exercise?.name)
          .filter(Boolean) as string[]
      )
    );
  }
  const completed = days.filter((d) => d.status === "completed").length;
  const skipped = days.filter((d) => d.status === "skipped").length;
  const rate = Number.isFinite(ratePerDay) ? ratePerDay : 0;

  const practice = await getPracticeInfo();
  const buffer = await renderToBuffer(
    FullReportDocument({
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
      from,
      to,
      bill: {
        exercises: exerciseNames,
        days,
        summary: {
          covered: days.length,
          completed,
          skipped,
          billableDays: completed,
          rate,
          total: completed * rate,
        },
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
      assessments,
      progress: progressPoints,
      stats: {
        planned: p.planned_sessions ?? 0,
        completed: sessionList.length,
        missed: missed ?? 0,
      },
      include,
    })
  );

  return {
    buffer: buffer as Buffer,
    patient: p,
    filename: `full-report-${p.patient_code ?? "patient"}-${from}_to_${to}.pdf`,
  };
}
