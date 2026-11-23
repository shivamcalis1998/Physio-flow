"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSession } from "@/lib/auth";
import type { ActionResult } from "./patients";

export interface BrowserSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** Save (or refresh) the current user's push subscription for this device. */
export async function savePushSubscription(
  sub: BrowserSubscription,
  userAgent?: string
): Promise<ActionResult> {
  try {
    const session = await getSession();
    if (!session) return { ok: false, error: "Not signed in" };
    if (!sub?.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) {
      return { ok: false, error: "Invalid subscription" };
    }
    // Service-role upsert: the session is already verified above, and we set
    // user_id ourselves. This lets a shared device's subscription be reassigned
    // to the current user (RLS would otherwise block taking over another
    // user's row by endpoint).
    const admin = createAdminClient();
    const { error } = await admin.from("push_subscriptions").upsert(
      {
        user_id: session.userId,
        endpoint: sub.endpoint,
        p256dh: sub.keys.p256dh,
        auth: sub.keys.auth,
        user_agent: userAgent ?? null,
      },
      { onConflict: "endpoint" }
    );
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Remove this device's subscription (when the user turns notifications off). */
export async function removePushSubscription(endpoint: string): Promise<ActionResult> {
  try {
    const session = await getSession();
    if (!session) return { ok: false, error: "Not signed in" };
    const supabase = createClient();
    const { error } = await supabase
      .from("push_subscriptions")
      .delete()
      .eq("endpoint", endpoint)
      .eq("user_id", session.userId);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
