#!/usr/bin/env node
/**
 * Remove all DEMO data (patients using the @physioflow.test domain, plus the
 * demo patient login). Does NOT touch the admin or the exercise library.
 *
 * Usage: node scripts/clear-demo.mjs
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
const DEMO_DOMAIN = "@physioflow.test";
if (!url || !key) {
  console.error("Missing Supabase env in .env.local");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });

async function main() {
  const { data: patients } = await db
    .from("patients")
    .select("id")
    .like("email", `%${DEMO_DOMAIN}`);
  const ids = (patients ?? []).map((p) => p.id);
  if (ids.length) {
    await db.from("patients").delete().in("id", ids);
    console.log(`✓ Deleted ${ids.length} demo patient record(s) (cascades to their data).`);
  } else {
    console.log("• No demo patient records found.");
  }

  // Delete demo auth logins (emails ending with the demo domain).
  let page = 1,
    removed = 0;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) break;
    for (const u of data.users) {
      if ((u.email || "").toLowerCase().endsWith(DEMO_DOMAIN)) {
        await db.auth.admin.deleteUser(u.id);
        removed += 1;
      }
    }
    if (data.users.length < 200) break;
    page += 1;
  }
  console.log(`✓ Removed ${removed} demo login(s).`);
  console.log("Done. Admin and exercise library are untouched.");
}
main().catch((e) => {
  console.error("Failed:", e.message || e);
  process.exit(1);
});
