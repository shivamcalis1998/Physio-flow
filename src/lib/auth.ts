import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { AppRole, Patient, Profile } from "@/lib/supabase/database.types";

export interface SessionContext {
  userId: string;
  email: string | null;
  role: AppRole;
  profile: Profile | null;
}

/** Returns the current session context, or null if not authenticated. */
export async function getSession(): Promise<SessionContext | null> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: roleRow }, { data: profile }] = await Promise.all([
    supabase.from("user_roles").select("role").eq("user_id", user.id).maybeSingle(),
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
  ]);

  return {
    userId: user.id,
    email: user.email ?? null,
    role: (roleRow?.role as AppRole) ?? "patient",
    profile: (profile as Profile) ?? null,
  };
}

/** Require any authenticated user; redirect to /login otherwise. */
export async function requireUser(): Promise<SessionContext> {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

/** Require the admin; patients are redirected to their portal. */
export async function requireAdmin(): Promise<SessionContext> {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "admin") redirect("/portal");
  return session;
}

/**
 * For use inside Server Actions: throws if the caller is not the admin.
 * (Unlike requireAdmin, it does not redirect — it surfaces an error to catch.)
 */
export async function assertAdmin(): Promise<SessionContext> {
  const session = await getSession();
  if (!session || session.role !== "admin") {
    throw new Error("Not authorized");
  }
  return session;
}

/**
 * For Server Actions: returns the current patient's record, or throws.
 * Does not redirect.
 */
export async function assertPatient(): Promise<{ userId: string; patient: Patient }> {
  const session = await getSession();
  if (!session || session.role !== "patient") throw new Error("Not authorized");
  const supabase = createClient();
  const { data: patient } = await supabase
    .from("patients")
    .select("*")
    .eq("profile_id", session.userId)
    .maybeSingle();
  if (!patient) throw new Error("No patient record linked to this account");
  return { userId: session.userId, patient: patient as Patient };
}

/** Require a patient; admin is redirected to the admin dashboard. */
export async function requirePatient(): Promise<
  SessionContext & { patient: Patient }
> {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "patient") redirect("/admin");

  const supabase = createClient();
  const { data: patient } = await supabase
    .from("patients")
    .select("*")
    .eq("profile_id", session.userId)
    .maybeSingle();

  // Gate the portal: a patient only reaches it once the admin has ACCEPTED them.
  // No record yet, or not accepted → the pending screen (top-level route,
  // OUTSIDE the portal layout, to avoid a redirect loop).
  if (!patient) redirect("/pending");
  if (!(patient as Patient).accepted) redirect("/pending");

  return { ...session, patient: patient as Patient };
}
