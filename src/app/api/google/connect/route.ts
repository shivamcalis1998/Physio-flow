import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await getSession();
  const { origin } = new URL(request.url);
  if (!session || session.role !== "admin") {
    return NextResponse.redirect(`${origin}/login`);
  }
  if (!process.env.GOOGLE_CLIENT_ID) {
    return NextResponse.redirect(`${origin}/admin/settings?google=missing_config`);
  }

  const site = process.env.NEXT_PUBLIC_SITE_URL ?? origin;
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: `${site}/api/google/callback`,
    response_type: "code",
    scope:
      "https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/userinfo.email",
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
  });
  return NextResponse.redirect(
    `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
  );
}
