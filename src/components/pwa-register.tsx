"use client";

import * as React from "react";

/**
 * Registers the service worker so PhysioFlow can be installed to the home
 * screen / desktop. Renders nothing. Registration is best-effort and silent.
 */
export function PwaRegister() {
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;
    const register = () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        /* ignore — installability is a progressive enhancement */
      });
    };
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }, []);

  return null;
}
