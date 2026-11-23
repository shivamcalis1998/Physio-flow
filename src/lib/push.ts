import "server-only";
import webpush from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";
import type { PushSubscriptionRow } from "@/lib/supabase/database.types";

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
const PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY;
const SUBJECT = process.env.VAPID_SUBJECT || "mailto:admin@physioflow.app";

let configured = false;
function ensureConfigured(): boolean {
  if (configured) return true;
  if (!PUBLIC_KEY || !PRIVATE_KEY) return false;
  webpush.setVapidDetails(SUBJECT, PUBLIC_KEY, PRIVATE_KEY);
  configured = true;
  return true;
}

export interface PushPayload {
  title: string;
  body?: string;
  url?: string;
  tag?: string;
}

/**
 * Send an OS push notification to every device a user has enabled. Best-effort:
 * if push isn't configured (no VAPID keys) it silently no-ops, mirroring how
 * email is skipped without a key. Dead subscriptions (410/404) are pruned.
 */
export async function sendPushToUser(userId: string, payload: PushPayload): Promise<void> {
  if (!userId || !ensureConfigured()) return;
  try {
    const admin = createAdminClient();
    const { data: subs } = await admin
      .from("push_subscriptions")
      .select("*")
      .eq("user_id", userId);
    if (!subs || subs.length === 0) return;

    // Current unread count → used to set the app-icon badge accurately.
    const { count: unread } = await admin
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("recipient_id", userId)
      .is("read_at", null);

    const body = JSON.stringify({
      title: payload.title,
      body: payload.body ?? "",
      url: payload.url ?? "/",
      tag: payload.tag,
      count: unread ?? undefined,
    });

    await Promise.all(
      (subs as PushSubscriptionRow[]).map(async (s) => {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            body,
            // High urgency + TTL so FCM delivers promptly instead of batching
            // the message under the phone's battery-saving (Doze) window.
            { urgency: "high", TTL: 86400 }
          );
        } catch (err) {
          const code = (err as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) {
            await admin.from("push_subscriptions").delete().eq("id", s.id);
          }
        }
      })
    );
  } catch {
    // Never let a push failure break the surrounding action.
  }
}
