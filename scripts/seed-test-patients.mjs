#!/usr/bin/env node
/**
 * Seed 5 dummy patients (admin-panel testing) with a diagnosis + a dated
 * Body-Map assessment each, so you can test the Anatomy ↔ patient features.
 *
 * All use the @physioflow.test email domain, so they're removed by:
 *   node scripts/clear-demo.mjs
 *
 * Usage: node scripts/seed-test-patients.mjs
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

function loadEnv(file) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    if (process.env[m[1]] === undefined)
      process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
  }
}
loadEnv(resolve(process.cwd(), ".env.local"));

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Missing Supabase env in .env.local");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });

const dateOnly = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

// region → approx normalised marker position on the 2D body chart.
const POS = {
  shoulder: [0.7, 0.18],
  "lower-back": [0.5, 0.4],
  knee: [0.57, 0.75],
  neck: [0.5, 0.15],
  ankle: [0.41, 0.91],
};

const PATIENTS = [
  {
    full_name: "Asha Mehta",
    email: "asha.mehta@physioflow.test",
    phone: "+91 90000 00001",
    date_of_birth: "1979-03-22",
    gender: "Female",
    diagnosis: "Adhesive capsulitis (frozen shoulder)",
    main_complaint: "Right shoulder stiffness, cannot reach overhead",
    pain_location: "Right shoulder",
    initial_pain_score: 6,
    planned_sessions: 10,
    body: { region: "shoulder", side: "right", view: "front", pain: 6, type: "Activity-related", note: "Pain on abduction above 90°" },
  },
  {
    full_name: "Rakesh Kumar",
    email: "rakesh.kumar@physioflow.test",
    phone: "+91 90000 00002",
    date_of_birth: "1987-11-02",
    gender: "Male",
    diagnosis: "Mechanical low back pain",
    main_complaint: "Lower back pain, worse on sitting long hours",
    pain_location: "Lumbar spine",
    initial_pain_score: 7,
    planned_sessions: 8,
    body: { region: "lower-back", side: "central", view: "back", pain: 7, type: "Constant", note: "Worse in the morning and on forward bending" },
  },
  {
    full_name: "Priya Nair",
    email: "priya.nair@physioflow.test",
    phone: "+91 90000 00003",
    date_of_birth: "1965-07-14",
    gender: "Female",
    diagnosis: "Knee osteoarthritis (right)",
    main_complaint: "Right knee pain while climbing stairs",
    pain_location: "Right knee",
    initial_pain_score: 5,
    planned_sessions: 12,
    body: { region: "knee", side: "right", view: "front", pain: 5, type: "Activity-related", note: "Crepitus and pain on stairs" },
  },
  {
    full_name: "Sunil Rao",
    email: "sunil.rao@physioflow.test",
    phone: "+91 90000 00004",
    date_of_birth: "1972-01-30",
    gender: "Male",
    diagnosis: "Cervical spondylosis",
    main_complaint: "Neck pain radiating to right arm",
    pain_location: "Cervical spine",
    initial_pain_score: 6,
    planned_sessions: 8,
    body: { region: "neck", side: "central", view: "back", pain: 6, type: "Intermittent", note: "Tingling into right forearm" },
  },
  {
    full_name: "Fatima Shaikh",
    email: "fatima.shaikh@physioflow.test",
    phone: "+91 90000 00005",
    date_of_birth: "1995-09-09",
    gender: "Female",
    diagnosis: "Lateral ankle sprain (left, grade II)",
    main_complaint: "Left ankle pain and swelling after a twist",
    pain_location: "Left ankle",
    initial_pain_score: 4,
    planned_sessions: 6,
    body: { region: "ankle", side: "left", view: "front", pain: 4, type: "Activity-related", note: "Pain on weight-bearing, mild swelling" },
  },
];

async function main() {
  console.log("→ Seeding 5 test patients…");
  for (const p of PATIENTS) {
    // Clean any prior copy with this email.
    await db.from("patients").delete().eq("email", p.email);

    const { data: patient, error } = await db
      .from("patients")
      .insert({
        full_name: p.full_name,
        email: p.email,
        phone: p.phone,
        date_of_birth: p.date_of_birth,
        gender: p.gender,
        diagnosis: p.diagnosis,
        main_complaint: p.main_complaint,
        pain_location: p.pain_location,
        initial_pain_score: p.initial_pain_score,
        planned_sessions: p.planned_sessions,
        treatment_status: "active",
        accepted: true,
      })
      .select("id")
      .single();
    if (error) {
      console.error(`  ✗ ${p.full_name}:`, error.message);
      continue;
    }

    // A dated body-map assessment with one marked region.
    const [x, y] = POS[p.body.region] ?? [0.5, 0.5];
    const { data: assessment } = await db
      .from("body_map_assessments")
      .insert({
        patient_id: patient.id,
        assessment_date: dateOnly(-2),
        summary: `Initial assessment — ${p.diagnosis}.`,
      })
      .select("id")
      .single();
    if (assessment) {
      await db.from("body_map_points").insert({
        assessment_id: assessment.id,
        region: p.body.region,
        side: p.body.side,
        body_view: p.body.view,
        pain_score: p.body.pain,
        pain_type: p.body.type,
        note: p.body.note,
        pos_x: x,
        pos_y: y,
      });
    }

    console.log(`  ✓ ${p.full_name} — ${p.diagnosis}`);
  }

  console.log("\n✓ Done. Open /admin/patients to see them.");
  console.log("  Remove later with: node scripts/clear-demo.mjs");
}

main().catch((e) => {
  console.error("Failed:", e.message || e);
  process.exit(1);
});
