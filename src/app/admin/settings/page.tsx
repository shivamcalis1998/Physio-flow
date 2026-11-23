import * as React from "react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shared/page-header";
import { SettingsForm } from "@/components/admin/settings-form";
import { GoogleCalendarCard } from "@/components/admin/google-calendar-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PushEnable } from "@/components/push-enable";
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
      <Card>
        <CardHeader>
          <CardTitle>Notifications</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-sm text-muted-foreground">
            Get alerts on this device — new booking requests, skip requests and more — even when the
            app is closed. Turn it on for each phone or computer you use.
          </p>
          <PushEnable />
        </CardContent>
      </Card>
      <SettingsForm settings={(data as PracticeSettings) ?? null} />
    </div>
  );
}
