"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { toast } from "@/components/ui/sonner";
import {
  markNotificationRead,
  markAllNotificationsRead,
} from "@/lib/actions/notifications";
import { formatDateTime, cn } from "@/lib/utils";
import type { NotificationRow } from "@/lib/supabase/database.types";

export function NotificationsBell({
  basePath,
  initialUnread,
  recipientId,
}: {
  basePath: string;
  initialUnread: number;
  recipientId: string;
}) {
  const router = useRouter();
  const [unread, setUnread] = React.useState(initialUnread);
  const [open, setOpen] = React.useState(false);
  const [items, setItems] = React.useState<NotificationRow[]>([]);
  const [loading, setLoading] = React.useState(false);

  const supabaseRef = React.useRef(createClient());

  const refreshUnread = React.useCallback(async () => {
    const { count } = await supabaseRef.current
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .is("read_at", null)
      .eq("recipient_id", recipientId);
    setUnread(count ?? 0);
  }, [recipientId]);

  const loadRecent = React.useCallback(async () => {
    setLoading(true);
    const { data } = await supabaseRef.current
      .from("notifications")
      .select("*")
      .eq("recipient_id", recipientId)
      .order("created_at", { ascending: false })
      .limit(8);
    setItems((data as NotificationRow[]) ?? []);
    setLoading(false);
  }, [recipientId]);

  // Keep `open` in a ref so the realtime channel isn't torn down on every toggle.
  const openRef = React.useRef(open);
  openRef.current = open;

  // Live unread count via realtime. On mobile/installed PWAs the socket can be
  // suspended while the app is backgrounded, so we also refresh the moment the
  // app returns to the foreground (event-driven — no periodic polling).
  React.useEffect(() => {
    const supabase = supabaseRef.current;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let active = true;

    const onChange = () => {
      refreshUnread();
      if (openRef.current) loadRecent();
    };

    (async () => {
      // Authenticate the realtime socket so RLS actually delivers the rows.
      const { data } = await supabase.auth.getSession();
      if (!active) return;
      if (data.session?.access_token) supabase.realtime.setAuth(data.session.access_token);
      channel = supabase
        .channel("notifications-bell")
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "notifications",
            filter: `recipient_id=eq.${recipientId}`,
          },
          onChange
        )
        .subscribe();
    })();

    const onVisible = () => {
      if (document.visibilityState === "visible") onChange();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);

    return () => {
      active = false;
      if (channel) supabase.removeChannel(channel);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [recipientId, refreshUnread, loadRecent]);

  // Keep the installed-app icon badge in sync with this user's unread count.
  React.useEffect(() => {
    const nav = navigator as Navigator & {
      setAppBadge?: (n?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (unread > 0) {
      nav.setAppBadge?.(unread).catch(() => {});
    } else {
      nav.clearAppBadge?.().catch(() => {});
      // Also dismiss any lingering push notifications in the tray — Android
      // counts those on the app icon even after they're marked read in-app.
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.ready
          .then((reg) => reg.getNotifications())
          .then((notes) => notes.forEach((n) => n.close()))
          .catch(() => {});
      }
    }
  }, [unread]);

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (next) loadRecent();
  }

  async function openItem(n: NotificationRow) {
    if (!n.read_at) {
      await markNotificationRead(n.id);
      refreshUnread();
    }
    setOpen(false);
    if (n.link) router.push(n.link);
  }

  async function readAll() {
    await markAllNotificationsRead();
    await Promise.all([refreshUnread(), loadRecent()]);
    toast.success("All marked as read");
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label="Notifications">
          <Bell className="h-5 w-5" />
          {unread > 0 ? (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-destructive-foreground">
              {unread > 9 ? "9+" : unread}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={12}
        className="w-[calc(100vw-1.5rem)] max-w-sm p-0 sm:w-80"
      >
        <div className="flex items-center justify-between border-b px-3 py-2.5">
          <p className="text-sm font-semibold">Notifications</p>
          {unread > 0 ? (
            <button
              onClick={readAll}
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary"
            >
              <CheckCheck className="h-3.5 w-3.5" /> Mark all read
            </button>
          ) : null}
        </div>

        <div className="max-h-80 overflow-y-auto">
          {loading ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">Loading…</p>
          ) : items.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">
              You&apos;re all caught up.
            </p>
          ) : (
            items.map((n) => (
              <button
                key={n.id}
                onClick={() => openItem(n)}
                className={cn(
                  "flex w-full gap-2.5 border-b px-3 py-2.5 text-left last:border-0 hover:bg-secondary",
                  !n.read_at && "bg-primary/5"
                )}
              >
                <span
                  className={cn(
                    "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                    n.read_at ? "bg-transparent" : "bg-primary"
                  )}
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{n.title}</span>
                  {n.body ? (
                    <span className="block truncate text-xs text-muted-foreground">{n.body}</span>
                  ) : null}
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">
                    {formatDateTime(n.created_at)}
                  </span>
                </span>
              </button>
            ))
          )}
        </div>

        <div className="border-t p-1">
          <Button
            variant="ghost"
            size="sm"
            className="w-full"
            onClick={() => {
              setOpen(false);
              router.push(basePath);
            }}
          >
            View all
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
