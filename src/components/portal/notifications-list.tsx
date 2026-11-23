"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Bell, CheckCheck, CalendarClock, Dumbbell, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { toast } from "@/components/ui/sonner";
import {
  markNotificationRead,
  markAllNotificationsRead,
} from "@/lib/actions/notifications";
import { formatDateTime, cn } from "@/lib/utils";
import type { NotificationRow } from "@/lib/supabase/database.types";

const iconFor: Record<string, typeof Bell> = {
  appointment_reminder: CalendarClock,
  exercise_reminder: Dumbbell,
  new_plan: Sparkles,
  follow_up: CalendarClock,
  reassessment: CalendarClock,
  system: Bell,
};

export function NotificationsList({ notifications }: { notifications: NotificationRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const hasUnread = notifications.some((n) => !n.read_at);

  async function readOne(id: string) {
    const res = await markNotificationRead(id);
    if (res.ok) router.refresh();
  }

  async function readAll() {
    setBusy(true);
    const res = await markAllNotificationsRead();
    setBusy(false);
    if (res.ok) {
      toast.success("All marked as read");
      router.refresh();
    }
  }

  if (notifications.length === 0) {
    return (
      <EmptyState
        icon={Bell}
        title="No notifications"
        description="Reminders and updates from Khushboo will show up here."
      />
    );
  }

  return (
    <div className="space-y-3">
      {hasUnread ? (
        <div className="flex justify-end">
          <Button variant="outline" size="sm" onClick={readAll} disabled={busy}>
            <CheckCheck className="h-4 w-4" /> Mark all read
          </Button>
        </div>
      ) : null}
      {notifications.map((n) => {
        const Icon = iconFor[n.type] ?? Bell;
        const inner = (
          <Card
            className={cn(
              "flex items-start gap-3 p-4 transition-colors",
              !n.read_at && "border-primary/40 bg-primary/5"
            )}
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/12 text-primary">
              <Icon className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                {!n.read_at ? <span className="h-2 w-2 rounded-full bg-primary" /> : null}
                <p className="font-medium">{n.title}</p>
              </div>
              {n.body ? <p className="mt-0.5 text-sm text-muted-foreground">{n.body}</p> : null}
              <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(n.created_at)}</p>
            </div>
          </Card>
        );
        return (
          <div key={n.id} onClick={() => !n.read_at && readOne(n.id)}>
            {n.link ? <Link href={n.link}>{inner}</Link> : inner}
          </div>
        );
      })}
    </div>
  );
}
