#!/usr/bin/env node
/**
 * Seed DEMO data for PhysioFlow so every screen has content while you test.
 *
 * Creates sample patients, appointments, treatment sessions, progress
 * measurements, a published exercise plan, reminders — and ONE demo patient
 * LOGIN you can sign in with immediately (no invite email needed).
 *
 * ⚠️  This is clearly-labelled SAMPLE data for testing, not real clinical data.
 *     All demo records use the "@physioflow.test" email domain and are deleted
 *     & recreated on each run, so it is safe to run repeatedly.
 *
 * Prerequisites: migrations + seed.sql already applied, and .env.local filled.
 *
 * Usage (PowerShell):
 *   node scripts/seed-demo.mjs
 *
 * Optional env:
 *   DEMO_PATIENT_PASSWORD   (default: Test1234!)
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
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const adminEmail = process.env.ADMIN_EMAIL;
const demoPassword = process.env.DEMO_PATIENT_PASSWORD || "Test1234!";
const DEMO_DOMAIN = "@physioflow.test";
const DEMO_LOGIN_EMAIL = `aarav.demo${DEMO_DOMAIN}`;

if (!url || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}

const db = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const iso = (d) => d.toISOString();
const dayOffset = (n, h = 9, m = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  d.setHours(h, m, 0, 0);
  return d;
};
const dateOnly = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

async function findUserByEmail(email) {
  let page = 1;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const u = data.users.find((x) => (x.email || "").toLowerCase() === email.toLowerCase());
    if (u) return u;
    if (data.users.length < 200) return null;
    page += 1;
  }
}

const PATIENTS = [
  {
    key: "aarav",
    full_name: "Aarav Sharma",
    email: DEMO_LOGIN_EMAIL,
    date_of_birth: "1988-04-12",
    gender: "Male",
    phone: "+91 98100 11111",
    diagnosis: "Post-op TKR (Left)",
    main_complaint: "Stiffness and pain after knee replacement",
    pain_location: "Left knee",
    initial_pain_score: 8,
    planned_sessions: 12,
    treatment_status: "active",
    hour: 9,
  },
  {
    key: "diya",
    full_name: "Diya Patel",
    email: `diya.demo${DEMO_DOMAIN}`,
    date_of_birth: "1995-09-30",
    gender: "Female",
    phone: "+91 98100 22222",
    diagnosis: "Cervical spondylosis",
    main_complaint: "Neck pain radiating to shoulder",
    pain_location: "Cervical spine",
    initial_pain_score: 6,
    planned_sessions: 8,
    treatment_status: "active",
    hour: 10,
  },
  {
    key: "rohan",
    full_name: "Rohan Mehta",
    email: `rohan.demo${DEMO_DOMAIN}`,
    date_of_birth: "1979-01-22",
    gender: "Male",
    phone: "+91 98100 33333",
    diagnosis: "Lumbar disc prolapse",
    main_complaint: "Lower back pain with sciatica",
    pain_location: "Lumbar spine",
    initial_pain_score: 7,
    planned_sessions: 10,
    treatment_status: "active",
    hour: 11,
  },
  {
    key: "ananya",
    full_name: "Ananya Rao",
    email: `ananya.demo${DEMO_DOMAIN}`,
    date_of_birth: "2001-06-05",
    gender: "Female",
    phone: "+91 98100 44444",
    diagnosis: "Ankle sprain (Grade II)",
    main_complaint: "Right ankle instability after sports injury",
    pain_location: "Right ankle",
    initial_pain_score: 5,
    planned_sessions: 6,
    treatment_status: "active",
    hour: 12,
  },
  {
    key: "vikram",
    full_name: "Vikram Singh",
    email: `vikram.demo${DEMO_DOMAIN}`,
    date_of_birth: "1965-11-18",
    gender: "Male",
    phone: "+91 98100 55555",
    diagnosis: "Frozen shoulder",
    main_complaint: "Reduced shoulder range of motion",
    pain_location: "Right shoulder",
    initial_pain_score: 6,
    planned_sessions: 9,
    treatment_status: "completed",
    hour: 13,
  },
];

async function cleanup() {
  // Delete demo patients (cascades to their appts/sessions/plans/progress).
  const { data: existing } = await db
    .from("patients")
    .select("id, email")
    .like("email", `%${DEMO_DOMAIN}`);
  const ids = (existing ?? []).map((p) => p.id);
  if (ids.length) {
    await db.from("patients").delete().in("id", ids);
    console.log(`• Removed ${ids.length} existing demo patient(s)`);
  }
}

async function main() {
  console.log("→ Seeding PhysioFlow demo data…");

  // admin id for created_by
  let adminId = null;
  if (adminEmail) {
    const admin = await findUserByEmail(adminEmail);
    adminId = admin?.id ?? null;
  }

  await cleanup();

  // Ensure there are some library exercises to build plans from.
  let { data: library } = await db.from("exercise_library").select("id, name").limit(6);
  if (!library || library.length === 0) {
    console.log("• Exercise library empty — inserting a few starter exercises");
    await db.from("exercise_library").insert([
      { name: "Quadriceps Sets", category: "knee_rehab", default_sets: 3, default_reps: 10, is_custom: false },
      { name: "Heel Slides", category: "tkr_rehab", default_sets: 2, default_reps: 10, is_custom: false },
      { name: "Chin Tucks", category: "cervical_rehab", default_sets: 3, default_reps: 10, is_custom: false },
    ]);
    ({ data: library } = await db.from("exercise_library").select("id, name").limit(6));
  }

  for (const p of PATIENTS) {
    const { hour, key, ...fields } = p;
    const { data: patient, error } = await db
      .from("patients")
      .insert({ ...fields, created_by: adminId })
      .select("id, full_name, email")
      .single();
    if (error) {
      console.error(`  ! Failed to insert ${p.full_name}:`, error.message);
      continue;
    }
    const pid = patient.id;

    // --- Appointments (distinct hour per patient → no global overlap clash) ---
    const appts = [
      { day: -14, status: "completed", type: "initial_assessment" },
      { day: -7, status: "completed", type: "treatment" },
      { day: 0, status: "scheduled", type: "treatment" }, // today
      { day: 5, status: "scheduled", type: "follow_up" },
    ];
    for (const a of appts) {
      const start = dayOffset(a.day, hour, 0);
      const end = dayOffset(a.day, hour, 45);
      await db.from("appointments").insert({
        patient_id: pid,
        starts_at: iso(start),
        ends_at: iso(end),
        type: a.type,
        status: a.status,
        created_by: adminId,
      });
    }

    // --- Treatment sessions (append-only history) ---
    const painTrack = [p.initial_pain_score, p.initial_pain_score - 2, p.initial_pain_score - 3];
    const sessionDays = [-14, -7, -2];
    for (let i = 0; i < sessionDays.length; i++) {
      await db.from("treatment_sessions").insert({
        patient_id: pid,
        session_date: dateOnly(sessionDays[i]),
        subjective: i === 0 ? "Reports significant pain and stiffness." : "Gradual improvement, less pain on movement.",
        objective: "ROM improving, swelling reducing.",
        pain_score: Math.max(0, painTrack[i]),
        exercises_performed: "Mobility + strengthening per plan",
        patient_response: "Tolerated well",
        next_plan: "Progress load next session",
        created_by: adminId,
      });
    }

    // --- Progress measurements (DEMO trend) ---
    const painSeries = [
      { d: -14, v: p.initial_pain_score },
      { d: -10, v: Math.max(0, p.initial_pain_score - 1) },
      { d: -7, v: Math.max(0, p.initial_pain_score - 2) },
      { d: -3, v: Math.max(0, p.initial_pain_score - 3) },
      { d: 0, v: Math.max(0, p.initial_pain_score - 4) },
    ];
    await db.from("progress_records").insert(
      painSeries.map((s) => ({
        patient_id: pid,
        recorded_on: dateOnly(s.d),
        metric: "pain",
        value: s.v,
        unit: "0–10",
        created_by: adminId,
      }))
    );
    const romSeries = [
      { d: -14, v: 70 },
      { d: -7, v: 90 },
      { d: 0, v: 110 },
    ];
    await db.from("progress_records").insert(
      romSeries.map((s) => ({
        patient_id: pid,
        recorded_on: dateOnly(s.d),
        metric: "rom",
        value: s.v,
        unit: "degrees",
        created_by: adminId,
      }))
    );

    // --- Published exercise plan ---
    const { data: plan } = await db
      .from("patient_exercise_plans")
      .insert({
        patient_id: pid,
        title: "Home exercise program",
        notes: "Perform daily. Stop if you feel sharp pain.",
        start_date: dateOnly(-7),
        published: true,
        created_by: adminId,
      })
      .select("id")
      .single();
    if (plan && library?.length) {
      await db.from("exercise_plan_items").insert(
        library.slice(0, 3).map((ex, i) => ({
          plan_id: plan.id,
          exercise_id: ex.id,
          sets: 3,
          reps: 10,
          frequency: "2x daily",
          sort_order: i,
        }))
      );
    }

    console.log(`  ✓ ${patient.full_name} (${patient.email})`);
  }

  // --- A demo patient LOGIN you can sign in with immediately ---
  let demoUser = await findUserByEmail(DEMO_LOGIN_EMAIL);
  if (!demoUser) {
    const { data, error } = await db.auth.admin.createUser({
      email: DEMO_LOGIN_EMAIL,
      password: demoPassword,
      email_confirm: true,
      user_metadata: { full_name: "Aarav Sharma" },
    });
    if (error) console.error("  ! Could not create demo login:", error.message);
    else demoUser = data.user;
  } else {
    await db.auth.admin.updateUserById(demoUser.id, { password: demoPassword });
  }

  if (demoUser) {
    // Link the login to Aarav's patient record and send a welcome notification.
    const { data: aarav } = await db
      .from("patients")
      .select("id")
      .eq("email", DEMO_LOGIN_EMAIL)
      .maybeSingle();
    if (aarav) {
      await db.from("patients").update({ profile_id: demoUser.id }).eq("id", aarav.id);
      await db.from("notifications").insert({
        recipient_id: demoUser.id,
        type: "new_plan",
        title: "Your exercise plan is ready",
        body: "Khushboo has published your home exercise program.",
        link: "/portal/exercises",
      });
    }
  }

  // --- A couple of admin reminders ---
  if (adminId) {
    await db.from("reminders").insert([
      {
        type: "follow_up",
        title: "Call Rohan Mehta for follow-up",
        message: "Check pain levels after last session.",
        due_at: iso(dayOffset(1, 10)),
        created_by: adminId,
      },
      {
        type: "reassessment",
        title: "Reassess Diya Patel",
        message: "Due for cervical ROM reassessment.",
        due_at: iso(dayOffset(3, 10)),
        created_by: adminId,
      },
    ]);
  }

  console.log("\n✓ Demo data seeded.");
  console.log("  Patient login →  email:", DEMO_LOGIN_EMAIL, " password:", demoPassword);
  console.log("  (Sign in at /login — it routes to the patient portal.)");
}

main().catch((e) => {
  console.error("Seed failed:", e.message || e);
  process.exit(1);
});
