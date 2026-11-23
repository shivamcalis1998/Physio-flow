import { redirect } from "next/navigation";
import { Clock, CheckCircle2, CalendarPlus } from "lucide-react";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/lib/actions/auth";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import type { Patient, AppointmentRequest } from "@/lib/supabase/database.types";

export const dynamic = "force-dynamic";

export default async function PendingPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role === "admin") redirect("/admin");

  const supabase = createClient();
  const [{ data: patient }, { data: request }] = await Promise.all([
    supabase.from("patients").select("*").eq("profile_id", session.userId).maybeSingle(),
    session.email
      ? supabase
          .from("appointment_requests")
          .select("*")
          .eq("email", session.email)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const p = patient as Patient | null;
  const req = request as AppointmentRequest | null;

  // If somehow accepted, send them into the portal.
  if (p?.accepted) redirect("/portal");

  const hasRequest = Boolean(req) || Boolean(p);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center">
      <Logo className="mb-10" />
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-warning/15 text-warning">
        <Clock className="h-8 w-8" />
      </div>

      {hasRequest ? (
        <>
          <h1 className="mt-6 font-display text-2xl font-semibold">We&apos;ve got your request</h1>
          <p className="mt-2 max-w-md text-sm text-muted-foreground">
            Thanks{p?.full_name ? `, ${p.full_name.split(" ")[0]}` : ""}! Khushboo is reviewing
            your request. Once it&apos;s accepted, your personal program and dashboard will unlock
            here automatically — just sign back in.
          </p>
          <ul className="mt-6 space-y-2 text-left text-sm text-muted-foreground">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-success" /> Request received
            </li>
            <li className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-warning" /> Waiting for the clinic to accept
            </li>
          </ul>
        </>
      ) : (
        <>
          <h1 className="mt-6 font-display text-2xl font-semibold">Let&apos;s get you started</h1>
          <p className="mt-2 max-w-md text-sm text-muted-foreground">
            Your login is active, but we don&apos;t have an appointment request from you yet.
            Request an appointment and the clinic will set up your program.
          </p>
          <Button asChild className="mt-6">
            <a href="/book">
              <CalendarPlus className="h-4 w-4" /> Request an appointment
            </a>
          </Button>
        </>
      )}

      <form action={signOut} className="mt-8">
        <Button type="submit" variant="outline">
          Sign out
        </Button>
      </form>
    </div>
  );
}
