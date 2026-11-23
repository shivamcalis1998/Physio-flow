"use client";

import * as React from "react";
import { Bell, BellOff, BellRing, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { savePushSubscription, removePushSubscription } from "@/lib/actions/push";

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

type State = "loading" | "unsupported" | "denied" | "off" | "on";

export function PushEnable() {
  const [state, setState] = React.useState<State>("loading");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

  const supported =
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;

  React.useEffect(() => {
    if (!supported || !publicKey) {
      setState("unsupported");
      return;
    }
    if (Notification.permission === "denied") {
      setState("denied");
      return;
    }
    navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => setState(sub ? "on" : "off"))
      .catch(() => setState("off"));
  }, [supported, publicKey]);

  async function enable() {
    if (!publicKey) {
      setErr("Missing NEXT_PUBLIC_VAPID_PUBLIC_KEY in this build.");
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        setErr(
          permission === "denied"
            ? "You chose Block. Allow notifications for this site in your phone/browser settings, then try again."
            : "Permission was not granted — tap Enable again and choose Allow."
        );
        return;
      }

      // Ensure our service worker is registered and active before subscribing.
      await navigator.serviceWorker.register("/sw.js").catch(() => {});
      const reg = await navigator.serviceWorker.ready;

      // Clear any stale subscription (e.g. made before the key was set) so a
      // fresh one is created with the current key — avoids InvalidStateError.
      const existing = await reg.pushManager.getSubscription();
      if (existing) {
        try {
          await existing.unsubscribe();
        } catch {
          /* ignore */
        }
      }

      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
      const json = sub.toJSON() as {
        endpoint?: string;
        keys?: { p256dh?: string; auth?: string };
      };
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        throw new Error("Browser returned an incomplete subscription.");
      }

      const res = await savePushSubscription(
        {
          endpoint: json.endpoint,
          keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
        },
        navigator.userAgent
      );
      if (!res.ok) throw new Error(res.error || "Could not save subscription.");

      setState("on");
      setErr(null);
      toast.success("Notifications enabled on this device");
    } catch (e) {
      const msg = (e as Error)?.message || String(e);
      setErr(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    setErr(null);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await removePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
      toast.success("Notifications turned off on this device");
    } catch (e) {
      setErr((e as Error).message || "Could not turn off notifications");
    } finally {
      setBusy(false);
    }
  }

  const errorLine = err ? (
    <p className="mt-2 break-words text-xs text-destructive">⚠ {err}</p>
  ) : null;

  if (state === "loading") {
    return (
      <Button variant="outline" size="sm" disabled>
        <Loader2 className="h-4 w-4 animate-spin" /> Checking…
      </Button>
    );
  }

  if (state === "unsupported") {
    return (
      <p className="text-xs text-muted-foreground">
        Push notifications aren&apos;t available in this browser. On iPhone, first install the app
        (Share → Add to Home Screen), then open it and enable notifications here.
      </p>
    );
  }

  if (state === "denied") {
    return (
      <div>
        <p className="text-xs text-muted-foreground">
          Notifications are blocked. Allow them for this site in your browser/phone settings, then
          reload.
        </p>
        {errorLine}
      </div>
    );
  }

  if (state === "on") {
    return (
      <div>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-sm text-success">
            <BellRing className="h-4 w-4" /> Notifications on for this device
          </span>
          <Button variant="ghost" size="sm" onClick={disable} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellOff className="h-4 w-4" />}
            Turn off
          </Button>
        </div>
        {errorLine}
      </div>
    );
  }

  return (
    <div>
      <Button variant="outline" size="sm" onClick={enable} disabled={busy}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bell className="h-4 w-4" />}
        Enable notifications on this device
      </Button>
      {errorLine}
    </div>
  );
}
