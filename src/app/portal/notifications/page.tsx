import { requirePatient } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shared/page-header";
import { NotificationsList } from "@/components/portal/notifications-list";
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
      <NotificationsList notifications={(data as NotificationRow[]) ?? []} />
    </div>
  );
}
