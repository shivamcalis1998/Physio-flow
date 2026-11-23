import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "./database.types";

const ADMIN_PREFIX = "/admin";
const PORTAL_PREFIX = "/portal";
const PUBLIC_PATHS = ["/login", "/setup-account", "/auth", "/forgot-password"];

/**
 * Refreshes the Supabase session cookie and enforces role-based access.
 *  - Unauthenticated users hitting a protected area  → /login
 *  - Authenticated users hitting /login or /          → their dashboard
 *  - Patients hitting /admin/*                         → /portal
 *  - Admin hitting /portal/*                           → /admin
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isProtected =
    pathname.startsWith(ADMIN_PREFIX) || pathname.startsWith(PORTAL_PREFIX);

  // Not signed in → bounce protected routes to login
  if (!user) {
    if (isProtected) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("redirectedFrom", pathname);
      return NextResponse.redirect(url);
    }
    return response;
  }

  // The role lookup is only needed for area-gating and the "/" / "/login"
  // redirects. Skip the DB round-trip for everything else (api, /book, etc.).
  const needsRole = isProtected || pathname === "/" || pathname === "/login";
  if (!needsRole) return response;

  // Signed in: resolve role (authoritative user_roles table)
  const { data: roleRow } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();
  const role = roleRow?.role ?? "patient";
  const home = role === "admin" ? "/admin" : "/portal";

  // Keep users inside their own area
  if (pathname.startsWith(ADMIN_PREFIX) && role !== "admin") {
    return NextResponse.redirect(new URL("/portal", request.url));
  }
  if (pathname.startsWith(PORTAL_PREFIX) && role !== "patient") {
    return NextResponse.redirect(new URL("/admin", request.url));
  }

  // Signed-in users shouldn't sit on the login page or bare root
  if (pathname === "/login" || pathname === "/") {
    return NextResponse.redirect(new URL(home, request.url));
  }

  return response;
}
