"use client";

import * as React from "react";

/**
 * Registers the service worker so PhysioFlow can be installed and can receive
 * Web Push. Also actively checks for a newer worker and lets it take over
 * immediately (the SW calls skipWaiting + clients.claim), so an installed PWA
 * doesn't keep running an outdated worker that can't handle push payloads.
 * Renders nothing.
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
