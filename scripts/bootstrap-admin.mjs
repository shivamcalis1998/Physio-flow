#!/usr/bin/env node
/**
 * Bootstrap the single PhysioFlow administrator (Khushboo).
 *
 * Creates — or elevates — exactly ONE admin account using the Supabase
 * service-role key. Safe to re-run (idempotent). Run AFTER migrations.
 *
 * Usage (PowerShell):
 *   $env:NEXT_PUBLIC_SUPABASE_URL="https://xxxx.supabase.co"
 *   $env:SUPABASE_SERVICE_ROLE_KEY="service-role-key"
 *   $env:ADMIN_EMAIL="khushboo@example.com"
 *   $env:ADMIN_PASSWORD="a-strong-password"      # optional; omit to send an invite instead
 *   node scripts/bootstrap-admin.mjs
 *
 * This file loads .env.local automatically if present.
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

// --- tiny .env.local loader (no extra dependency) --------------------------
function loadEnv(file) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    const key = m[1];
    let val = m[2].trim().replace(/^["']|["']$/g, "");
    if (process.env[key] === undefined) process.env[key] = val;
  }
}
loadEnv(resolve(process.cwd(), ".env.local"));

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = process.env.ADMIN_EMAIL;
const password = process.env.ADMIN_PASSWORD; // optional
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

if (!url || !serviceKey || !email) {
  console.error(
    "Missing env. Required: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_EMAIL."
  );
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function findUserByEmail(targetEmail) {
  // Paginate through users (fine for a single-admin practice).
  let page = 1;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const found = data.users.find(
      (u) => (u.email || "").toLowerCase() === targetEmail.toLowerCase()
    );
    if (found) return found;
    if (data.users.length < 200) return null;
    page += 1;
  }
}

async function main() {
  console.log(`→ Bootstrapping admin for ${email}`);

  let user = await findUserByEmail(email);

  if (!user) {
    if (password) {
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: process.env.NEXT_PUBLIC_PRACTICE_THERAPIST || "Khushboo" },
      });
      if (error) throw error;
      user = data.user;
      console.log("✓ Created admin user with password.");
    } else {
      const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
        redirectTo: `${siteUrl}/setup-account`,
      });
      if (error) throw error;
      user = data.user;
      console.log("✓ Invited admin user by email (they must set a password via the link).");
    }
  } else {
    console.log("• Admin user already exists.");
  }

  // Ensure a profile row exists (the signup trigger usually handles this).
  await admin.from("profiles").upsert(
    { id: user.id, full_name: process.env.NEXT_PUBLIC_PRACTICE_THERAPIST || "Khushboo" },
    { onConflict: "id" }
  );

  // Elevate to admin in the authoritative user_roles table (service role bypasses RLS).
  const { error: roleErr } = await admin
    .from("user_roles")
    .upsert({ user_id: user.id, role: "admin" }, { onConflict: "user_id" });
  if (roleErr) throw roleErr;

  // Demote any other admins — enforce exactly ONE admin.
  const { error: demoteErr } = await admin
    .from("user_roles")
    .update({ role: "patient" })
    .eq("role", "admin")
    .neq("user_id", user.id);
  if (demoteErr) throw demoteErr;

  console.log("✓ Role set to admin. Any other admins were demoted.");
  console.log("Done. Admin user id:", user.id);
}

main().catch((e) => {
  console.error("Bootstrap failed:", e.message || e);
  process.exit(1);
});
