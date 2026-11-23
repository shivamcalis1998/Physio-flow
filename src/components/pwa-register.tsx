"use client";

import * as React from "react";
import { savePushSubscription } from "@/lib/actions/push";

/**
 * Registers the service worker so PhysioFlow can be installed and can receive
 * Web Push. Also actively checks for a newer worker and lets it take over
 * immediately (the SW calls skipWaiting + clients.claim), so an installed PWA
 * doesn't keep running an outdated worker that can't handle push payloads.
 *
 * It also re-binds any existing push subscription to the currently logged-in
 * user on each load — so on a shared device, logging in as a different user
 * (e.g. admin → patient) claims the device for that user automatically, with
 * no need to turn notifications off and on again. Renders nothing.
 */
export function PwaRegister() {
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;

    let reg: ServiceWorkerRegistration | undefined;

    const register = async () => {
      try {
        reg = await navigator.serviceWorker.register("/sw.js");
        // Pull any newer worker right away (installed PWAs can lag behind).
        reg.update();

        // Re-bind an existing subscription to whoever is logged in now.
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          const j = sub.toJSON() as {
            endpoint?: string;
            keys?: { p256dh?: string; auth?: string };
          };
          if (j.endpoint && j.keys?.p256dh && j.keys?.auth) {
            // No-op server-side if signed out ("Not signed in") — safe to ignore.
            await savePushSubscription(
              { endpoint: j.endpoint, keys: { p256dh: j.keys.p256dh, auth: j.keys.auth } },
              navigator.userAgent
            ).catch(() => {});
          }
        }
      } catch {
        /* installability/push is a progressive enhancement — ignore */
      }
    };

    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });

    // Re-check for a new worker whenever the app is brought to the foreground.
    const onVisible = () => {
      if (document.visibilityState === "visible") reg?.update();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      window.removeEventListener("load", register);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return null;
}
