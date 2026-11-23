import * as React from "react";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/app-shell";
import { GlobalSearch } from "@/components/admin/global-search";
import { NotificationsBell } from "@/components/shared/notifications-bell";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requireAdmin();
  const supabase = createClient();

  const { count: unread } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .is("read_at", null)
    .eq("recipient_id", session.userId);

  const name = session.profile?.full_name ?? "Khushboo";

  return (
    <AppShell
      navKey="admin"
      user={{
        name,
        email: session.email,
        avatarUrl: session.profile?.avatar_url,
        roleLabel: "Physiotherapist",
      }}
      topbarExtras={
        <>
          <GlobalSearch />
          <NotificationsBell
            basePath="/admin/notifications"
            initialUnread={unread ?? 0}
            recipientId={session.userId}
          />
        </>
      }
    >
      {children}
    </AppShell>
  );
}
