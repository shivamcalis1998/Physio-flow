import { requirePatient } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shared/page-header";
import { NotificationsList } from "@/components/portal/notifications-list";
import { Card, CardContent } from "@/components/ui/card";
import { PushEnable } from "@/components/push-enable";
import type { NotificationRow } from "@/lib/supabase/database.types";

export const dynamic = "force-dynamic";

export default async function PortalNotificationsPage() {
  const { userId } = await requirePatient();
  const supabase = createClient();
  const { data } = await supabase
    .from("notifications")
    .select("*")
    .eq("recipient_id", userId)
    .order("created_at", { ascending: false })
    .limit(50);

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader title="Notifications" description="Reminders and updates from your clinic." />
      <Card>
        <CardContent className="space-y-2 pt-6">
          <p className="text-sm text-muted-foreground">
            Get reminders and clinic updates on this device, even when the app is closed.
          </p>
          <PushEnable />
        </CardContent>
      </Card>
      <NotificationsList notifications={(data as NotificationRow[]) ?? []} />
    </div>
  );
}
