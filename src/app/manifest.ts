import type { MetadataRoute } from "next";

/**
 * Web App Manifest — makes PhysioFlow installable ("Add to Home Screen") on
 * phones and desktops, opening in a standalone app window. Served at
 * /manifest.webmanifest by Next.js.
 */
export default function manifest(): MetadataRoute.Manifest {
  const name = process.env.NEXT_PUBLIC_PRACTICE_NAME || "PhysioFlow";
  return {
    name,
    short_name: "PhysioFlow",
    description:
      "PhysioFlow — physiotherapy practice management. Admin dashboard and secure patient portal.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f6f3ea",
    theme_color: "#6c7a5e",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
