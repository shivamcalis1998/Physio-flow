import "server-only";

/**
 * Minimal email sender using the Resend HTTP API (no SDK dependency).
 * If RESEND_API_KEY is not configured, this is a safe no-op that reports
 * `skipped: true` — the app never claims an email was sent when it wasn't.
 *
 * Setup:
 *   1. Create a free account at resend.com
 *   2. Add RESEND_API_KEY to .env.local
 *   3. (Optional) Verify a domain and set RESEND_FROM="Clinic <noreply@yourdomain>"
 *      Until then, Resend allows sending from "onboarding@resend.dev" for testing.
 */
export interface SendEmailResult {
  ok: boolean;
  skipped?: boolean;
  error?: string;
}

export async function sendEmail(opts: {
  to: string | string[];
  subject: string;
  html: string;
  replyTo?: string;
  /** Optional file attachments (content is base64-encoded). */
  attachments?: { filename: string; content: string }[];
}): Promise<SendEmailResult> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, skipped: true };

  const from = process.env.RESEND_FROM || "PhysioFlow <onboarding@resend.dev>";
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: Array.isArray(opts.to) ? opts.to : [opts.to],
        subject: opts.subject,
        html: opts.html,
        ...(opts.replyTo ? { reply_to: opts.replyTo } : {}),
        ...(opts.attachments && opts.attachments.length
          ? { attachments: opts.attachments }
          : {}),
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return { ok: false, error: `Resend ${res.status}: ${body.slice(0, 200)}` };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
