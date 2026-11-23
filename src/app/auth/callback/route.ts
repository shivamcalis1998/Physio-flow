import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

/**
 * Auth callback for invite / recovery / confirmation links.
 * Supports both the PKCE `?code=` flow and the `?token_hash=&type=` flow,
 * establishes the session cookie, then forwards to `next` (default: home).
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = searchParams.get("next") ?? "/";

  const supabase = createClient();

  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // Sync the Google name + profile picture onto the profile each login.
      const u = data.user;
      const meta = (u?.user_metadata ?? {}) as Record<string, string>;
      const avatar = meta.avatar_url || meta.picture || null;
      const name = meta.full_name || meta.name || null;
      if (u && (avatar || name)) {
        const patch: Record<string, string> = {};
        if (avatar) patch.avatar_url = avatar;
        if (name) patch.full_name = name;
        await supabase.from("profiles").update(patch).eq("id", u.id);
      }
      return NextResponse.redirect(`${origin}${next}`);
    }
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback`);
}
