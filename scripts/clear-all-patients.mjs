#!/usr/bin/env node
/**
 * Wipe ALL patient data for a fresh start.
 *   Deletes: every patient (cascades to appointments, sessions, programs,
 *   progress, plans, shared reports), all appointment requests, all
 *   notifications, and all non-admin login accounts.
 *   Keeps: the admin, the exercise library, practice settings, Google link.
 *
 * Safety: requires the --yes flag.
 *   node scripts/clear-all-patients.mjs --yes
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

if (!process.argv.includes("--yes")) {
  console.error("This permanently deletes ALL patients. Re-run with --yes to confirm.");
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const adminEmail = (process.env.ADMIN_EMAIL || "").toLowerCase();
if (!url || !key) {
  console.error("Missing Supabase env in .env.local");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });
const ALL = "00000000-0000-0000-0000-000000000000";

async function main() {
  console.log("→ Clearing all patient data…");

  await db.from("appointment_requests").delete().neq("id", ALL);
  console.log("  ✓ appointment requests cleared");

  await db.from("notifications").delete().neq("id", ALL);
  console.log("  ✓ notifications cleared");

  // Deleting patients cascades to their appointments, sessions, programs,
  // progress records, exercise plans and shared reports.
  const { count } = await db
    .from("patients")
    .delete({ count: "exact" })
    .neq("id", ALL);
  console.log(`  ✓ ${count ?? 0} patient record(s) + all their data cleared`);

  // Remove all login accounts except the admin.
  let page = 1,
    removed = 0;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) break;
    for (const u of data.users) {
      if ((u.email || "").toLowerCase() !== adminEmail) {
        await db.auth.admin.deleteUser(u.id);
        removed += 1;
      }
    }
    if (data.users.length < 200) break;
    page += 1;
  }
  console.log(`  ✓ ${removed} patient login(s) removed (admin kept)`);

  console.log("\n✓ Done. Clean slate — add your real patients now.");
}
main().catch((e) => {
  console.error("Failed:", e.message || e);
  process.exit(1);
});
