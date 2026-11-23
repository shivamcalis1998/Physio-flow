import "server-only";
import { sendPushToUser } from "./push";
import type { NotificationType } from "@/lib/supabase/database.types";

/** Minimal structural client type — accepts both the server and admin clients. */
type NotifClient = {
  from: (table: "notifications") => {
    insert: (values: {
      recipient_id: string;
      type: NotificationType;
      title: string;
      body: string | null;
      link: string | null;
    }) => PromiseLike<{ error: unknown }>;
  };
};

export interface Notification {
  recipientId: string;
  type: NotificationType;
  title: string;
  body?: string | null;
  link?: string | null;
}

/**
 * Create an in-app notification AND send a Web Push so it shows on the user's
 * phone/desktop even when the app is closed. Push is best-effort: if it isn't
 * configured or the user has no subscriptions, only the in-app row is written.
 *
 * Pass whichever Supabase client the caller already holds (user-session server
 * client or the service-role admin client) so RLS behaves as before.
 */
export async function notifyUser(client: NotifClient, n: Notification): Promise<void> {
  if (!n.recipientId) return;
  await client.from("notifications").insert({
    recipient_id: n.recipientId,
    type: n.type,
    title: n.title,
    body: n.body ?? null,
    link: n.link ?? null,
  });
  await sendPushToUser(n.recipientId, {
    title: n.title,
    body: n.body ?? undefined,
    url: n.link ?? "/",
  });
}
