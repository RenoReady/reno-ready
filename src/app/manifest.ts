import type { MetadataRoute } from "next";

/**
 * Web app manifest (/manifest.webmanifest): lets phones save Reno Ready to the
 * home screen as an app (own icon, opens full screen without the browser bar).
 * The how-to guide is src/components/ui/AddToHomeScreen.tsx.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Reno Ready",
    short_name: "Reno Ready",
    description: "Design your bathroom, kitchen or bedroom in seconds, with an AI preview and an itemised cost estimate.",
    id: "/",
    // tagged so visits from the home-screen icon show as "homescreen" in the reports
    start_url: "/?utm_source=homescreen&utm_medium=app",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#F5F0E8",
    theme_color: "#F5F0E8",
    categories: ["lifestyle", "productivity"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
