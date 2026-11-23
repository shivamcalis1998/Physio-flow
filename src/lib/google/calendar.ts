import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { APPOINTMENT_TYPE_LABEL } from "@/lib/utils";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const CAL_BASE = "https://www.googleapis.com/calendar/v3";

export interface SyncAppt {
  patientName: string;
  type: string;
  notes: string | null;
  starts_at: string;
  ends_at: string;
}

interface IntegrationRow {
  admin_user_id: string;
  refresh_token: string | null;
  access_token: string | null;
  token_expiry: string | null;
  calendar_id: string;
  connected_email: string | null;
}

export async function getIntegration(): Promise<IntegrationRow | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("google_integration")
    .select("*")
    .limit(1)
    .maybeSingle();
  return (data as IntegrationRow) ?? null;
}

export async function isCalendarConnected(): Promise<{ connected: boolean; email: string | null }> {
  try {
    const row = await getIntegration();
    return { connected: Boolean(row?.refresh_token), email: row?.connected_email ?? null };
  } catch {
    return { connected: false, email: null };
  }
}

/** Returns a valid access token (refreshing if needed), or null if not connected. */
async function getAccessToken(): Promise<{ token: string; calendarId: string } | null> {
  const admin = createAdminClient();
  const row = await getIntegration();
  if (!row?.refresh_token) return null;

  const stillValid =
    row.access_token &&
    row.token_expiry &&
    new Date(row.token_expiry).getTime() > Date.now() + 60_000;
  if (stillValid) return { token: row.access_token!, calendarId: row.calendar_id };

  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
    refresh_token: row.refresh_token,
    grant_type: "refresh_token",
  });
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString(),
  });
  if (!res.ok) return null;
  const j = await res.json();
  const expiry = new Date(Date.now() + (j.expires_in ?? 3600) * 1000).toISOString();
  await admin
    .from("google_integration")
    .update({ access_token: j.access_token, token_expiry: expiry })
    .eq("admin_user_id", row.admin_user_id);
  return { token: j.access_token, calendarId: row.calendar_id };
}

function eventBody(a: SyncAppt) {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  return {
    summary: `Physio — ${a.patientName}`,
    description: `${APPOINTMENT_TYPE_LABEL[a.type] ?? a.type}${
      a.notes ? `\n${a.notes}` : ""
    }\n\nvia PhysioFlow`,
    start: { dateTime: a.starts_at, timeZone: tz },
    end: { dateTime: a.ends_at, timeZone: tz },
  };
}

/** Create a calendar event; returns its id, or null if not connected / failed. */
export async function syncCreateEvent(a: SyncAppt): Promise<string | null> {
  try {
    const auth = await getAccessToken();
    if (!auth) return null;
    const res = await fetch(
      `${CAL_BASE}/calendars/${encodeURIComponent(auth.calendarId)}/events`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${auth.token}`, "Content-Type": "application/json" },
        body: JSON.stringify(eventBody(a)),
      }
    );
    if (!res.ok) return null;
    const j = await res.json();
    return (j.id as string) ?? null;
  } catch {
    return null;
  }
}

export async function syncUpdateEvent(eventId: string, a: SyncAppt): Promise<void> {
  try {
    const auth = await getAccessToken();
    if (!auth) return;
    await fetch(
      `${CAL_BASE}/calendars/${encodeURIComponent(auth.calendarId)}/events/${eventId}`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${auth.token}`, "Content-Type": "application/json" },
        body: JSON.stringify(eventBody(a)),
      }
    );
  } catch {
    /* best-effort */
  }
}

export async function syncDeleteEvent(eventId: string): Promise<void> {
  try {
    const auth = await getAccessToken();
    if (!auth) return;
    await fetch(
      `${CAL_BASE}/calendars/${encodeURIComponent(auth.calendarId)}/events/${eventId}`,
      { method: "DELETE", headers: { Authorization: `Bearer ${auth.token}` } }
    );
  } catch {
    /* best-effort */
  }
}
