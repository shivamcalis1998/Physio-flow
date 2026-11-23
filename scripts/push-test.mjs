#!/usr/bin/env node
/* Diagnostic: check push_subscriptions + send a test Web Push. Temp script. */
import { createClient } from "@supabase/supabase-js";
import webpush from "web-push";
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
const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
const priv = process.env.VAPID_PRIVATE_KEY;
const subject = process.env.VAPID_SUBJECT || "mailto:admin@physioflow.app";

console.log("VAPID public key (first 12):", (pub || "").slice(0, 12), "len", (pub || "").length);
console.log("VAPID private present:", !!priv, "subject:", subject);

const db = createClient(url, key, { auth: { persistSession: false } });

const { data, error } = await db
  .from("push_subscriptions")
  .select("id, user_id, endpoint, p256dh, auth, user_agent, created_at")
  .order("created_at", { ascending: false });

if (error) {
  console.error("\n❌ Could not read push_subscriptions:", error.message);
  console.error("   (If it says the relation does not exist, migration 0017 was NOT run.)");
  process.exit(1);
}

console.log(`\nFound ${data.length} subscription(s):`);
for (const s of data) {
  let host = "?";
  try { host = new URL(s.endpoint).host; } catch {}
  console.log(`  • user ${s.user_id.slice(0, 8)}…  via ${host}  (${s.user_agent || "?"})  ${s.created_at}`);
}

if (!data.length) {
  console.log("\n⚠ No subscriptions saved. The phone's 'Enable notifications' never reached the DB.");
  process.exit(0);
}

webpush.setVapidDetails(subject, pub, priv);
const payload = JSON.stringify({
  title: "PhysioFlow test ✅",
  body: "If you see this, push works end-to-end.",
  url: "/",
});

console.log("\nSending test push to each subscription…");
for (const s of data) {
  try {
    await webpush.sendNotification(
      { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
      payload
    );
    console.log(`  ✓ sent OK -> ${s.user_id.slice(0, 8)}…`);
  } catch (e) {
    console.log(`  ✗ FAILED -> ${s.user_id.slice(0, 8)}…  status=${e.statusCode}  ${e.body || e.message}`);
  }
}
console.log("\nDone. Check the phone for the test notification.");
