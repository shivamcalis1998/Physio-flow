import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await getSession();
  const { origin, searchParams } = new URL(request.url);
  if (!session || session.role !== "admin") {
    return NextResponse.redirect(`${origin}/login`);
  }

  const code = searchParams.get("code");
  if (!code) {
    return NextResponse.redirect(`${origin}/admin/settings?google=error`);
  }

  const site = process.env.NEXT_PUBLIC_SITE_URL ?? origin;

  // Exchange the code for tokens.
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      code,
      grant_type: "authorization_code",
      redirect_uri: `${site}/api/google/callback`,
    }).toString(),
  });
  if (!tokenRes.ok) {
    return NextResponse.redirect(`${origin}/admin/settings?google=token_error`);
  }
  const tok = await tokenRes.json();

  // Which Google account connected?
  let email: string | null = null;
  try {
    const uRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: `Bearer ${tok.access_token}` },
    });
    if (uRes.ok) email = (await uRes.json()).email ?? null;
  } catch {
    /* ignore */
  }

  const admin = createAdminClient();
  await admin.from("google_integration").upsert(
    {
      admin_user_id: session.userId,
      // Google only returns refresh_token on consent; keep the existing one if absent.
      ...(tok.refresh_token ? { refresh_token: tok.refresh_token } : {}),
      access_token: tok.access_token,
      token_expiry: new Date(Date.now() + (tok.expires_in ?? 3600) * 1000).toISOString(),
      connected_email: email,
      calendar_id: "primary",
    },
    { onConflict: "admin_user_id" }
  );

  return NextResponse.redirect(`${origin}/admin/settings?google=connected`);
}
