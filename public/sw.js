/**
 * PhysioFlow service worker.
 *
 * Responsibilities:
 *  1. Make the app installable (an active fetch handler is required).
 *  2. Receive Web Push messages and show OS notifications — so the installed
 *     PWA notifies on the phone/desktop even when the app is closed.
 *
 * It deliberately does NOT cache pages/API responses: the app is live/realtime
 * and stale cached data would be misleading. Every request hits the network.
 */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

// No offline caching — pass through to the network.
self.addEventListener("fetch", () => {});

// A push arrived from the server → show a notification.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "PhysioFlow", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "PhysioFlow";
  const options = {
    body: data.body || "",
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag: data.tag || undefined,
    data: { url: data.url || "/" },
  };
  // Keep the app-icon badge in sync with the real unread count.
  if (typeof data.count === "number" && self.navigator) {
    if (data.count > 0) self.navigator.setAppBadge?.(data.count).catch(() => {});
    else self.navigator.clearAppBadge?.().catch(() => {});
  }
  event.waitUntil(self.registration.showNotification(title, options));
});

// Tapping a notification focuses an open tab or opens the target URL.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          client.navigate(url);
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    })
  );
});
