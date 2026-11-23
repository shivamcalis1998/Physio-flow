"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarCheck, Loader2, Link2, Link2Off, CheckCircle2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/components/ui/sonner";
import { disconnectCalendar } from "@/lib/actions/google";

export function GoogleCalendarCard({
  connected,
  email,
}: {
  connected: boolean;
  email: string | null;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    const g = params.get("google");
    if (!g) return;
    if (g === "connected") toast.success("Google Calendar connected");
    else if (g === "missing_config") toast.error("Google Calendar isn't configured (missing keys).");
    else if (g) toast.error("Couldn't connect Google Calendar. Please try again.");
    router.replace("/admin/settings");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  async function onDisconnect() {
    setBusy(true);
    const res = await disconnectCalendar();
    setBusy(false);
    if (res.ok) {
      toast.success("Google Calendar disconnected");
      router.refresh();
    } else toast.error(res.error ?? "Failed");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarCheck className="h-4 w-4 text-primary" /> Google Calendar
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Sync your PhysioFlow appointments to Google Calendar. New appointments are added, reschedules
          update, and cancellations are removed — automatically.
        </p>
        {connected ? (
          <>
            <div className="flex items-center gap-2 text-sm">
              <Badge variant="success">
                <CheckCircle2 className="mr-1 h-3 w-3" /> Connected
              </Badge>
              {email ? <span className="text-muted-foreground">{email}</span> : null}
            </div>
            <Button variant="outline" onClick={onDisconnect} disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2Off className="h-4 w-4" />}
              Disconnect
            </Button>
          </>
        ) : (
          <Button asChild>
            <a href="/api/google/connect">
              <Link2 className="h-4 w-4" /> Connect Google Calendar
            </a>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
