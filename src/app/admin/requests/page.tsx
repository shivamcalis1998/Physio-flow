import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shared/page-header";
import { RequestsManager } from "@/components/admin/requests-manager";
import { Button } from "@/components/ui/button";
import { ExternalLink } from "lucide-react";
import type { AppointmentRequest, PracticeSettings } from "@/lib/supabase/database.types";

export const dynamic = "force-dynamic";

export default async function RequestsPage() {
  const supabase = createClient();
  const [{ data: requests }, { data: settings }] = await Promise.all([
    supabase.from("appointment_requests").select("*").order("created_at", { ascending: false }),
    supabase.from("practice_settings").select("therapist_name").maybeSingle(),
  ]);

  const therapist =
    (settings as Pick<PracticeSettings, "therapist_name"> | null)?.therapist_name ??
    process.env.NEXT_PUBLIC_PRACTICE_THERAPIST ??
    "Khushboo";

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader
        title="Appointment requests"
        description="New enquiries from your public booking page."
        actions={
          <Button asChild variant="outline">
            <a href="/book" target="_blank" rel="noreferrer">
              <ExternalLink className="h-4 w-4" /> View booking page
            </a>
          </Button>
        }
      />
      <RequestsManager
        requests={(requests as AppointmentRequest[]) ?? []}
        therapist={therapist}
      />
    </div>
  );
}
