import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import { PageHeader } from "@/components/shared/page-header";
import { NotificationsList } from "@/components/portal/notifications-list";
import type { NotificationRow } from "@/lib/supabase/database.types";

export const dynamic = "force-dynamic";

export default async function AdminNotificationsPage() {
  const session = await requireAdmin();
  const supabase = createClient();
  const { data } = await supabase
    .from("notifications")
    .select("*")
    .eq("recipient_id", session.userId)
    .order("created_at", { ascending: false })
    .limit(50);

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader
        title="Notifications"
        description="New appointment requests, returning-patient requests and updates."
      />
      <NotificationsList notifications={(data as NotificationRow[]) ?? []} />
    </div>
  );
}
