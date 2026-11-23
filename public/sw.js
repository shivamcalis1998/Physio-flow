/**
 * PhysioFlow service worker — intentionally minimal.
 *
 * Its only job is to make the app installable (an active fetch handler is
 * required for the browser install prompt). It deliberately does NOT cache
 * pages or API responses, because the app is live/realtime and stale cached
 * data would be misleading. Every request goes straight to the network.
 */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {
  // No-op: let the network handle every request (no offline caching).
});
