import * as React from "react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shared/page-header";
import { SettingsForm } from "@/components/admin/settings-form";
import { GoogleCalendarCard } from "@/components/admin/google-calendar-card";
import { isCalendarConnected } from "@/lib/google/calendar";
import type { PracticeSettings } from "@/lib/supabase/database.types";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const supabase = createClient();
  const [{ data }, calendar] = await Promise.all([
    supabase.from("practice_settings").select("*").maybeSingle(),
    isCalendarConnected(),
  ]);

  return (
    <div className="max-w-3xl space-y-6 animate-fade-in">
      <PageHeader
        title="Settings"
        description="Your practice details, integrations and account security."
      />
      <React.Suspense>
        <GoogleCalendarCard connected={calendar.connected} email={calendar.email} />
      </React.Suspense>
      <SettingsForm settings={(data as PracticeSettings) ?? null} />
    </div>
  );
}
