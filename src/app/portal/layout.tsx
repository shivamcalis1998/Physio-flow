import * as React from "react";
import { requirePatient } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/app-shell";
import { NotificationsBell } from "@/components/shared/notifications-bell";
import { RealtimeRefresher } from "@/components/portal/realtime-refresher";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const { userId, email, profile, patient } = await requirePatient();
  const supabase = createClient();

  const { count: unread } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .is("read_at", null)
    .eq("recipient_id", userId);

  return (
    <AppShell
      navKey="patient"
      user={{
        name: patient.full_name ?? profile?.full_name ?? "Patient",
        email,
        avatarUrl: profile?.avatar_url,
        roleLabel: "Patient",
      }}
      topbarExtras={
        <NotificationsBell
          basePath="/portal/notifications"
          initialUnread={unread ?? 0}
          recipientId={userId}
        />
      }
    >
      <RealtimeRefresher patientId={patient.id} userId={userId} />
      {children}
    </AppShell>
  );
}
