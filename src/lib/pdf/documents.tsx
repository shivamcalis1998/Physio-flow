import * as React from "react";
import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  Font,
} from "@react-pdf/renderer";
import { rupeeFontRegular, rupeeFontBold } from "./fonts";
import { formatClockRange } from "@/lib/utils";

// Embedded subset of DejaVu Sans that includes the ₹ (Rupee) glyph, which the
// built-in Helvetica lacks. Used for currency amounts so bills render ₹ cleanly.
Font.register({
  family: "Rupee",
  fonts: [
    { src: rupeeFontRegular, fontWeight: "normal" },
    { src: rupeeFontBold, fontWeight: "bold" },
  ],
});

/* PhysioFlow PDF design — warm, clean, printable. Uses built-in Helvetica. */
const sage = "#6c7a5e";
const ink = "#2b2e26";
const muted = "#6b6f63";
const line = "#e0ddd1";

const styles = StyleSheet.create({
  page: {
    paddingTop: 44,
    paddingBottom: 56,
    paddingHorizontal: 44,
    fontSize: 10,
    color: ink,
    fontFamily: "Helvetica",
    lineHeight: 1.5,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    borderBottomWidth: 2,
    borderBottomColor: sage,
    paddingBottom: 12,
    marginBottom: 18,
  },
  brand: { fontSize: 20, color: sage, fontFamily: "Helvetica-Bold" },
  brandSub: { fontSize: 9, color: muted, marginTop: 2 },
  clinicBox: { textAlign: "right", fontSize: 9, color: muted, maxWidth: 220 },
  docTitle: { fontSize: 15, fontFamily: "Helvetica-Bold", marginBottom: 2 },
  metaRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 16 },
  section: { marginBottom: 14 },
  sectionTitle: {
    fontSize: 11,
    fontFamily: "Helvetica-Bold",
    color: sage,
    marginBottom: 6,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  infoGrid: { flexDirection: "row", flexWrap: "wrap" },
  infoCell: { width: "50%", marginBottom: 5 },
  label: { color: muted, fontSize: 8, textTransform: "uppercase" },
  value: { fontSize: 10 },
  card: {
    borderWidth: 1,
    borderColor: line,
    borderRadius: 6,
    padding: 10,
    marginBottom: 8,
  },
  exHeader: { flexDirection: "row", justifyContent: "space-between", marginBottom: 4 },
  exName: { fontFamily: "Helvetica-Bold", fontSize: 11 },
  dose: { color: sage, fontSize: 9 },
  small: { fontSize: 9, color: muted },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: line,
    paddingVertical: 4,
  },
  th: { fontFamily: "Helvetica-Bold", fontSize: 9, color: muted },
  footer: {
    position: "absolute",
    bottom: 28,
    left: 44,
    right: 44,
    borderTopWidth: 1,
    borderTopColor: line,
    paddingTop: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 8,
    color: muted,
  },
});

export interface Practice {
  clinic_name: string;
  therapist_name: string;
  qualifications?: string | null;
  clinic_address?: string | null;
  contact_phone?: string | null;
  contact_email?: string | null;
}

function Header({ practice, title }: { practice: Practice; title: string }) {
  return (
    <View style={styles.headerRow}>
      <View>
        <Text style={styles.brand}>PhysioFlow</Text>
        <Text style={styles.brandSub}>{title}</Text>
      </View>
      <View style={styles.clinicBox}>
        <Text style={{ fontFamily: "Helvetica-Bold", color: ink }}>{practice.clinic_name}</Text>
        <Text>
          {practice.therapist_name}
          {practice.qualifications ? `, ${practice.qualifications}` : ""}
        </Text>
        {practice.clinic_address ? <Text>{practice.clinic_address}</Text> : null}
        {practice.contact_phone ? <Text>{practice.contact_phone}</Text> : null}
        {practice.contact_email ? <Text>{practice.contact_email}</Text> : null}
      </View>
    </View>
  );
}

function Footer({ practice }: { practice: Practice }) {
  return (
    <View style={styles.footer} fixed>
      <Text>{practice.clinic_name}</Text>
      <Text
        render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`}
      />
    </View>
  );
}

function fmt(d?: string | null) {
  if (!d) return "—";
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export interface PatientHeaderInfo {
  full_name: string;
  patient_code: string | null;
  date_of_birth: string | null;
  diagnosis: string | null;
}

function PatientBlock({ patient }: { patient: PatientHeaderInfo }) {
  return (
    <View style={styles.section}>
      <View style={styles.infoGrid}>
        <View style={styles.infoCell}>
          <Text style={styles.label}>Patient</Text>
          <Text style={styles.value}>{patient.full_name}</Text>
        </View>
        <View style={styles.infoCell}>
          <Text style={styles.label}>Patient ID</Text>
          <Text style={styles.value}>{patient.patient_code ?? "—"}</Text>
        </View>
        <View style={styles.infoCell}>
          <Text style={styles.label}>Date of birth</Text>
          <Text style={styles.value}>{fmt(patient.date_of_birth)}</Text>
        </View>
        <View style={styles.infoCell}>
          <Text style={styles.label}>Diagnosis</Text>
          <Text style={styles.value}>{patient.diagnosis ?? "—"}</Text>
        </View>
      </View>
    </View>
  );
}

/* ---------------- Exercise prescription ---------------- */
export interface PrescriptionItem {
  name: string;
  sets: number | null;
  reps: number | null;
  duration: string | null;
  frequency: string | null;
  instructions: string | null;
}

export function PrescriptionDocument({
  practice,
  patient,
  planTitle,
  planNotes,
  startDate,
  endDate,
  items,
}: {
  practice: Practice;
  patient: PatientHeaderInfo;
  planTitle: string;
  planNotes: string | null;
  startDate: string | null;
  endDate: string | null;
  items: PrescriptionItem[];
}) {
  return (
    <Document title={`Exercise Prescription — ${patient.full_name}`}>
      <Page size="A4" style={styles.page}>
        <Header practice={practice} title="Exercise Prescription" />
        <Text style={styles.docTitle}>{planTitle}</Text>
        <View style={styles.metaRow}>
          <Text style={styles.small}>
            {startDate ? `From ${fmt(startDate)}` : ""}
            {endDate ? ` to ${fmt(endDate)}` : ""}
          </Text>
          <Text style={styles.small}>Issued {fmt(new Date().toISOString())}</Text>
        </View>

        <PatientBlock patient={patient} />

        {planNotes ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Instructions</Text>
            <Text>{planNotes}</Text>
          </View>
        ) : null}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Prescribed exercises</Text>
          {items.map((it, i) => (
            <View key={i} style={styles.card} wrap={false}>
              <View style={styles.exHeader}>
                <Text style={styles.exName}>
                  {i + 1}. {it.name}
                </Text>
                <Text style={styles.dose}>
                  {[
                    it.sets ? `${it.sets} sets` : null,
                    it.reps ? `${it.reps} reps` : null,
                    it.duration,
                    it.frequency,
                  ]
                    .filter(Boolean)
                    .join("  ·  ")}
                </Text>
              </View>
              {it.instructions ? <Text style={styles.small}>{it.instructions}</Text> : null}
            </View>
          ))}
        </View>

        <View style={styles.section}>
          <Text style={styles.small}>
            Perform exercises as prescribed. Stop and contact the clinic if you experience sharp
            pain, dizziness or unusual swelling.
          </Text>
        </View>

        <Footer practice={practice} />
      </Page>
    </Document>
  );
}

/* ---------------- Treatment summary / progress report ---------------- */
export interface SummarySession {
  session_date: string;
  session_number: number | null;
  pain_score: number | null;
  subjective: string | null;
  objective: string | null;
  next_plan: string | null;
}

export interface ProgressPoint {
  metric: string;
  first: number | null;
  last: number | null;
  recorded: number;
}

/* ---------------- Period / billing report ---------------- */
export interface PeriodDay {
  day_number: number;
  performed_on: string;
  status: string;
  started_at?: string | null;
  ended_at?: string | null;
}

function money(n: number) {
  return "₹" + n.toLocaleString("en-IN");
}
// Apply the Rupee-capable font to any Text that renders a money() value.
const moneyFont = { fontFamily: "Rupee" } as const;

export function PeriodReportDocument({
  practice,
  patient,
  from,
  to,
  diagnosis,
  exercises,
  days,
  summary,
}: {
  practice: Practice;
  patient: PatientHeaderInfo;
  from: string;
  to: string;
  diagnosis: string | null;
  exercises: string[];
  days: PeriodDay[];
  summary: {
    covered: number;
    completed: number;
    skipped: number;
    billableDays: number;
    rate: number;
    total: number;
  };
}) {
  return (
    <Document title={`Period Report — ${patient.full_name}`}>
      <Page size="A4" style={styles.page}>
        <Header practice={practice} title="Treatment & Billing Report" />
        <View style={styles.metaRow}>
          <Text style={styles.small}>
            Period: {fmt(from)} — {fmt(to)}
          </Text>
          <Text style={styles.small}>Issued {fmt(new Date().toISOString())}</Text>
        </View>

        <PatientBlock patient={patient} />

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Summary</Text>
          <View style={styles.infoGrid}>
            <View style={styles.infoCell}>
              <Text style={styles.label}>Diagnosis</Text>
              <Text style={styles.value}>{diagnosis ?? "—"}</Text>
            </View>
            <View style={styles.infoCell}>
              <Text style={styles.label}>Days covered</Text>
              <Text style={styles.value}>{summary.covered}</Text>
            </View>
            <View style={styles.infoCell}>
              <Text style={styles.label}>Completed</Text>
              <Text style={styles.value}>{summary.completed}</Text>
            </View>
            <View style={styles.infoCell}>
              <Text style={styles.label}>Skipped</Text>
              <Text style={styles.value}>{summary.skipped}</Text>
            </View>
          </View>
        </View>

        {exercises.length ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Exercises in the program</Text>
            {exercises.map((e, i) => (
              <Text key={i} style={{ fontSize: 10 }}>
                • {e}
              </Text>
            ))}
          </View>
        ) : null}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Day-by-day</Text>
          <View style={styles.tableRow}>
            <Text style={[styles.th, { width: "16%" }]}>Day</Text>
            <Text style={[styles.th, { width: "30%" }]}>Date</Text>
            <Text style={[styles.th, { width: "32%" }]}>Visit time</Text>
            <Text style={[styles.th, { width: "22%" }]}>Status</Text>
          </View>
          {days.length === 0 ? (
            <Text style={styles.small}>No days logged in this period.</Text>
          ) : (
            days.map((d, i) => (
              <View key={i} style={styles.tableRow}>
                <Text style={{ width: "16%" }}>Day {d.day_number}</Text>
                <Text style={{ width: "30%" }}>{fmt(d.performed_on)}</Text>
                <Text style={{ width: "32%" }}>{formatClockRange(d.started_at, d.ended_at) || "—"}</Text>
                <Text style={{ width: "22%" }}>{d.status}</Text>
              </View>
            ))
          )}
        </View>

        {/* Payment */}
        <View style={[styles.section, { marginTop: 10 }]}>
          <Text style={styles.sectionTitle}>Payment</Text>
          <View style={styles.tableRow}>
            <Text style={{ width: "70%" }}>Charge per day</Text>
            <Text style={[{ width: "30%", textAlign: "right" }, moneyFont]}>{money(summary.rate)}</Text>
          </View>
          <View style={styles.tableRow}>
            <Text style={{ width: "70%" }}>Billable days (completed)</Text>
            <Text style={{ width: "30%", textAlign: "right" }}>{summary.billableDays}</Text>
          </View>
          <View style={[styles.tableRow, { borderBottomWidth: 0 }]}>
            <Text style={{ width: "70%", fontFamily: "Helvetica-Bold" }}>Total amount</Text>
            <Text
              style={{
                width: "30%",
                textAlign: "right",
                fontFamily: "Rupee",
                fontWeight: "bold",
                color: sage,
              }}
            >
              {money(summary.total)}
            </Text>
          </View>
        </View>

        <Footer practice={practice} />
      </Page>
    </Document>
  );
}

export interface AffectedArea {
  label: string;
  side: string;
  pain: number | null;
  note: string | null;
}

export interface AffectedAssessment {
  date: string;
  summary?: string | null;
  areas: AffectedArea[];
}

export function TreatmentSummaryDocument({
  practice,
  patient,
  stats,
  sessions,
  progress,
  assessments = [],
}: {
  practice: Practice;
  patient: PatientHeaderInfo & {
    main_complaint: string | null;
    initial_pain_score: number | null;
    registration_date: string;
  };
  stats: { planned: number; completed: number; missed: number };
  sessions: SummarySession[];
  progress: ProgressPoint[];
  assessments?: AffectedAssessment[];
}) {
  return (
    <Document title={`Treatment Summary — ${patient.full_name}`}>
      <Page size="A4" style={styles.page}>
        <Header practice={practice} title="Treatment Summary" />
        <PatientBlock patient={patient} />

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Overview</Text>
          <View style={styles.infoGrid}>
            <View style={styles.infoCell}>
              <Text style={styles.label}>Main complaint</Text>
              <Text style={styles.value}>{patient.main_complaint ?? "—"}</Text>
            </View>
            <View style={styles.infoCell}>
              <Text style={styles.label}>Registered</Text>
              <Text style={styles.value}>{fmt(patient.registration_date)}</Text>
            </View>
            <View style={styles.infoCell}>
              <Text style={styles.label}>Initial pain</Text>
              <Text style={styles.value}>
                {patient.initial_pain_score != null ? `${patient.initial_pain_score}/10` : "—"}
              </Text>
            </View>
            <View style={styles.infoCell}>
              <Text style={styles.label}>Sessions</Text>
              <Text style={styles.value}>
                {stats.completed} completed{stats.planned ? ` / ${stats.planned} planned` : ""} ·{" "}
                {stats.missed} missed
              </Text>
            </View>
          </View>
        </View>

        {assessments.length ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              Body-map assessments{assessments.length > 1 ? ` (${assessments.length})` : ""}
            </Text>
            {assessments.map((asm, ai) => (
              <View key={ai} style={{ marginBottom: 8 }}>
                <Text style={[styles.label, { marginBottom: 3 }]} wrap={false}>
                  {fmt(asm.date)} — {asm.areas.length} area{asm.areas.length === 1 ? "" : "s"}
                  {asm.summary ? `: ${asm.summary}` : ""}
                </Text>
                <View style={styles.tableRow} wrap={false}>
                  <Text style={[styles.th, { width: "40%" }]}>Area</Text>
                  <Text style={[styles.th, { width: "15%" }]}>Pain</Text>
                  <Text style={[styles.th, { width: "45%" }]}>Note</Text>
                </View>
                {asm.areas.map((a, i) => (
                  <View key={i} style={styles.tableRow} wrap={false}>
                    <Text style={{ width: "40%" }}>
                      {a.label}
                      {a.side !== "central" ? ` (${a.side})` : ""}
                    </Text>
                    <Text style={{ width: "15%" }}>{a.pain != null ? `${a.pain}/10` : "—"}</Text>
                    <Text style={{ width: "45%" }}>{a.note ?? "—"}</Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        ) : null}

        {progress.length ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Progress (recorded measurements)</Text>
            <View style={styles.tableRow}>
              <Text style={[styles.th, { width: "40%" }]}>Metric</Text>
              <Text style={[styles.th, { width: "20%" }]}>First</Text>
              <Text style={[styles.th, { width: "20%" }]}>Latest</Text>
              <Text style={[styles.th, { width: "20%" }]}>Points</Text>
            </View>
            {progress.map((p, i) => (
              <View key={i} style={styles.tableRow}>
                <Text style={{ width: "40%" }}>{p.metric}</Text>
                <Text style={{ width: "20%" }}>{p.first ?? "—"}</Text>
                <Text style={{ width: "20%" }}>{p.last ?? "—"}</Text>
                <Text style={{ width: "20%" }}>{p.recorded}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Session history</Text>
          {sessions.length === 0 ? (
            <Text style={styles.small}>No sessions recorded.</Text>
          ) : (
            sessions.map((s, i) => (
              <View key={i} style={styles.card} wrap={false}>
                <View style={styles.exHeader}>
                  <Text style={styles.exName}>
                    Session #{s.session_number ?? i + 1} — {fmt(s.session_date)}
                  </Text>
                  <Text style={styles.dose}>
                    {s.pain_score != null ? `Pain ${s.pain_score}/10` : ""}
                  </Text>
                </View>
                {s.subjective ? <Text style={styles.small}>S: {s.subjective}</Text> : null}
                {s.objective ? <Text style={styles.small}>O: {s.objective}</Text> : null}
                {s.next_plan ? <Text style={styles.small}>Plan: {s.next_plan}</Text> : null}
              </View>
            ))
          )}
        </View>

        <Text style={[styles.small, { marginTop: 10 }]}>
          Measurements shown are the actual recorded assessment values. No values are estimated.
        </Text>

        <Footer practice={practice} />
      </Page>
    </Document>
  );
}

/* ---------------- Full combined report ----------------
 * One PDF in the requested order: Bill → Sessions → Assessment → Summary. */
export interface ReportInclude {
  bill: boolean;
  assessment: boolean;
  summary: boolean;
}

export function FullReportDocument({
  practice,
  patient,
  from,
  to,
  bill,
  sessions,
  assessments = [],
  progress,
  stats,
  include = { bill: true, assessment: true, summary: true },
}: {
  practice: Practice;
  patient: PatientHeaderInfo & {
    main_complaint: string | null;
    initial_pain_score: number | null;
    registration_date: string;
  };
  from: string;
  to: string;
  bill: {
    exercises: string[];
    days: PeriodDay[];
    summary: {
      covered: number;
      completed: number;
      skipped: number;
      billableDays: number;
      rate: number;
      total: number;
    };
  };
  sessions: SummarySession[];
  assessments?: AffectedAssessment[];
  progress: ProgressPoint[];
  stats: { planned: number; completed: number; missed: number };
  include?: ReportInclude;
}) {
  return (
    <Document title={`Full Report — ${patient.full_name}`}>
      <Page size="A4" style={styles.page}>
        <Header practice={practice} title="Treatment, Billing & Clinical Report" />
        <View style={styles.metaRow}>
          <Text style={styles.small}>
            Period: {fmt(from)} — {fmt(to)}
          </Text>
          <Text style={styles.small}>Issued {fmt(new Date().toISOString())}</Text>
        </View>

        <PatientBlock patient={patient} />

        {/* 1) BILL — on top */}
        {include.bill ? (
        <>
        <View style={[styles.section, { marginTop: 4 }]} wrap={false}>
          <Text style={styles.sectionTitle}>Bill</Text>
          <View style={styles.tableRow}>
            <Text style={{ width: "70%" }}>Charge per day</Text>
            <Text style={[{ width: "30%", textAlign: "right" }, moneyFont]}>
              {money(bill.summary.rate)}
            </Text>
          </View>
          <View style={styles.tableRow}>
            <Text style={{ width: "70%" }}>Billable days (completed)</Text>
            <Text style={{ width: "30%", textAlign: "right" }}>{bill.summary.billableDays}</Text>
          </View>
          <View style={styles.tableRow}>
            <Text style={{ width: "70%" }}>Days covered / skipped</Text>
            <Text style={{ width: "30%", textAlign: "right" }}>
              {bill.summary.covered} / {bill.summary.skipped}
            </Text>
          </View>
          <View style={[styles.tableRow, { borderBottomWidth: 0 }]}>
            <Text style={{ width: "70%", fontFamily: "Helvetica-Bold" }}>Total amount</Text>
            <Text
              style={{
                width: "30%",
                textAlign: "right",
                fontFamily: "Rupee",
                fontWeight: "bold",
                color: sage,
              }}
            >
              {money(bill.summary.total)}
            </Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Day-by-day</Text>
          <View style={styles.tableRow}>
            <Text style={[styles.th, { width: "16%" }]}>Day</Text>
            <Text style={[styles.th, { width: "30%" }]}>Date</Text>
            <Text style={[styles.th, { width: "32%" }]}>Visit time</Text>
            <Text style={[styles.th, { width: "22%" }]}>Status</Text>
          </View>
          {bill.days.length === 0 ? (
            <Text style={styles.small}>No days logged in this period.</Text>
          ) : (
            bill.days.map((d, i) => (
              <View key={i} style={styles.tableRow}>
                <Text style={{ width: "16%" }}>Day {d.day_number}</Text>
                <Text style={{ width: "30%" }}>{fmt(d.performed_on)}</Text>
                <Text style={{ width: "32%" }}>
                  {formatClockRange(d.started_at, d.ended_at) || "—"}
                </Text>
                <Text style={{ width: "22%" }}>{d.status}</Text>
              </View>
            ))
          )}
        </View>
        </>
        ) : null}

        {/* 2) SESSIONS (part of the Summary selection) */}
        {include.summary ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Sessions</Text>
          {sessions.length === 0 ? (
            <Text style={styles.small}>No sessions recorded.</Text>
          ) : (
            sessions.map((s, i) => (
              <View key={i} style={styles.card} wrap={false}>
                <View style={styles.exHeader}>
                  <Text style={styles.exName}>
                    Session #{s.session_number ?? i + 1} — {fmt(s.session_date)}
                  </Text>
                  <Text style={styles.dose}>
                    {s.pain_score != null ? `Pain ${s.pain_score}/10` : ""}
                  </Text>
                </View>
                {s.subjective ? <Text style={styles.small}>S: {s.subjective}</Text> : null}
                {s.objective ? <Text style={styles.small}>O: {s.objective}</Text> : null}
                {s.next_plan ? <Text style={styles.small}>Plan: {s.next_plan}</Text> : null}
              </View>
            ))
          )}
        </View>
        ) : null}

        {/* 3) ASSESSMENT */}
        {include.assessment && assessments.length ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              Body-map assessments{assessments.length > 1 ? ` (${assessments.length})` : ""}
            </Text>
            {assessments.map((asm, ai) => (
              <View key={ai} style={{ marginBottom: 8 }}>
                <Text style={[styles.label, { marginBottom: 3 }]} wrap={false}>
                  {fmt(asm.date)} — {asm.areas.length} area{asm.areas.length === 1 ? "" : "s"}
                  {asm.summary ? `: ${asm.summary}` : ""}
                </Text>
                <View style={styles.tableRow} wrap={false}>
                  <Text style={[styles.th, { width: "40%" }]}>Area</Text>
                  <Text style={[styles.th, { width: "15%" }]}>Pain</Text>
                  <Text style={[styles.th, { width: "45%" }]}>Note</Text>
                </View>
                {asm.areas.map((a, i) => (
                  <View key={i} style={styles.tableRow} wrap={false}>
                    <Text style={{ width: "40%" }}>
                      {a.label}
                      {a.side !== "central" ? ` (${a.side})` : ""}
                    </Text>
                    <Text style={{ width: "15%" }}>{a.pain != null ? `${a.pain}/10` : "—"}</Text>
                    <Text style={{ width: "45%" }}>{a.note ?? "—"}</Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        ) : null}

        {/* 4) SUMMARY */}
        {include.summary ? (
        <>
        <View style={styles.section} wrap={false}>
          <Text style={styles.sectionTitle}>Summary</Text>
          <View style={styles.infoGrid}>
            <View style={styles.infoCell}>
              <Text style={styles.label}>Main complaint</Text>
              <Text style={styles.value}>{patient.main_complaint ?? "—"}</Text>
            </View>
            <View style={styles.infoCell}>
              <Text style={styles.label}>Initial pain</Text>
              <Text style={styles.value}>
                {patient.initial_pain_score != null ? `${patient.initial_pain_score}/10` : "—"}
              </Text>
            </View>
            <View style={styles.infoCell}>
              <Text style={styles.label}>Sessions</Text>
              <Text style={styles.value}>
                {stats.completed} completed{stats.planned ? ` / ${stats.planned} planned` : ""} ·{" "}
                {stats.missed} missed
              </Text>
            </View>
            <View style={styles.infoCell}>
              <Text style={styles.label}>Registered</Text>
              <Text style={styles.value}>{fmt(patient.registration_date)}</Text>
            </View>
          </View>
        </View>

        {progress.length ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Progress (recorded measurements)</Text>
            <View style={styles.tableRow}>
              <Text style={[styles.th, { width: "40%" }]}>Metric</Text>
              <Text style={[styles.th, { width: "20%" }]}>First</Text>
              <Text style={[styles.th, { width: "20%" }]}>Latest</Text>
              <Text style={[styles.th, { width: "20%" }]}>Points</Text>
            </View>
            {progress.map((p, i) => (
              <View key={i} style={styles.tableRow}>
                <Text style={{ width: "40%" }}>{p.metric}</Text>
                <Text style={{ width: "20%" }}>{p.first ?? "—"}</Text>
                <Text style={{ width: "20%" }}>{p.last ?? "—"}</Text>
                <Text style={{ width: "20%" }}>{p.recorded}</Text>
              </View>
            ))}
          </View>
        ) : null}
        </>
        ) : null}

        <Footer practice={practice} />
      </Page>
    </Document>
  );
}
