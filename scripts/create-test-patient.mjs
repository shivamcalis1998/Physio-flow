#!/usr/bin/env node
/**
 * Create ONE temporary test patient with a login + a little portal content,
 * so you can sign in as a patient and see the portal.
 *
 * Email: testpatient@physioflow.test   Password: Test1234!
 * Uses the @physioflow.test domain, so `node scripts/clear-demo.mjs` removes it.
 *
 * Usage: node scripts/create-test-patient.mjs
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
const EMAIL = "testpatient@physioflow.test";
const PASSWORD = "Test1234!";
if (!url || !key) {
  console.error("Missing Supabase env in .env.local");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });

const iso = (d) => d.toISOString();
const dayOffset = (n, h = 14, m = 0) => {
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
  while (true) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const u = data.users.find((x) => (x.email || "").toLowerCase() === email.toLowerCase());
    if (u) return u;
    if (data.users.length < 200) return null;
    page += 1;
  }
}

async function main() {
  console.log("→ Creating test patient…");

  // Clean any prior test patient with this email.
  await db.from("patients").delete().eq("email", EMAIL);

  const { data: patient, error } = await db
    .from("patients")
    .insert({
      full_name: "Test Patient",
      email: EMAIL,
      phone: "+91 90000 00000",
      date_of_birth: "1990-05-15",
      gender: "Other",
      diagnosis: "Lower back pain",
      main_complaint: "Stiffness and pain in the lower back",
      pain_location: "Lumbar spine",
      initial_pain_score: 7,
      planned_sessions: 8,
      treatment_status: "active",
      accepted: true,
    })
    .select("id")
    .single();
  if (error) throw error;
  const pid = patient.id;

  // Appointments at 14:00 (unlikely to clash with your real schedule).
  await db.from("appointments").insert([
    { patient_id: pid, starts_at: iso(dayOffset(-3, 14)), ends_at: iso(dayOffset(-3, 14, 45)), type: "treatment", status: "completed" },
    { patient_id: pid, starts_at: iso(dayOffset(3, 14)), ends_at: iso(dayOffset(3, 14, 45)), type: "follow_up", status: "scheduled" },
  ]);

  // A session + progress so charts have data.
  await db.from("treatment_sessions").insert({
    patient_id: pid,
    session_date: dateOnly(-3),
    subjective: "Reports back pain, worse in the morning.",
    objective: "Reduced lumbar flexion.",
    pain_score: 6,
    next_plan: "Continue mobility + core program.",
  });
  await db.from("progress_records").insert([
    { patient_id: pid, recorded_on: dateOnly(-14), metric: "pain", value: 7, unit: "0–10" },
    { patient_id: pid, recorded_on: dateOnly(-7), metric: "pain", value: 5, unit: "0–10" },
    { patient_id: pid, recorded_on: dateOnly(0), metric: "pain", value: 3, unit: "0–10" },
  ]);

  // An active treatment program on Day 3, with routine + 2 logged days.
  const { data: library } = await db.from("exercise_library").select("id").limit(3);
  const { data: program } = await db
    .from("treatment_programs")
    .insert({
      patient_id: pid,
      title: "Lower back rehab program",
      status: "active",
      current_day: 3,
      started_on: dateOnly(-2),
    })
    .select("id")
    .single();
  if (program && library?.length) {
    await db.from("program_exercises").insert(
      library.map((ex, i) => ({
        program_id: program.id,
        exercise_id: ex.id,
        sets: 3,
        reps: 10,
        frequency: "2x daily",
        sort_order: i,
      }))
    );
    await db.from("program_days").insert([
      { program_id: program.id, day_number: 1, status: "completed", performed_on: dateOnly(-2) },
      { program_id: program.id, day_number: 2, status: "skipped", performed_on: dateOnly(-1) },
    ]);
  }

  // Create (or reset) the login and link it to the record.
  let user = await findUserByEmail(EMAIL);
  if (!user) {
    const { data, error: uErr } = await db.auth.admin.createUser({
      email: EMAIL,
      password: PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: "Test Patient" },
    });
    if (uErr) throw uErr;
    user = data.user;
  } else {
    await db.auth.admin.updateUserById(user.id, { password: PASSWORD });
  }
  await db.from("patients").update({ profile_id: user.id }).eq("id", pid);
  await db.from("notifications").insert({
    recipient_id: user.id,
    type: "new_plan",
    title: "Your exercise plan is ready",
    body: "A new home exercise program has been published for you.",
    link: "/portal/exercises",
  });

  console.log("\n✓ Test patient ready.");
  console.log("  Login →  email:", EMAIL, " password:", PASSWORD);
  console.log("  Sign in at /login (use an incognito window). Remove later with: node scripts/clear-demo.mjs");
}

main().catch((e) => {
  console.error("Failed:", e.message || e);
  process.exit(1);
});
