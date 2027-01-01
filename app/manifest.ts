import type { MetadataRoute } from "next";
import { HOME_HREF } from "@/lib/path/flag";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "JAMB Prep",
    short_name: "JAMB Prep",
    description: "Free JAMB UTME practice: Quick Five, subject practice, timed drills and full CBT mock exams.",
    id: "/",
    start_url: HOME_HREF,
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    // The same green as the splash, so the installed app opens into it with no white flash.
    background_color: "#14532D",
    theme_color: "#14532D",
    categories: ["education"],
    icons: [
      { src: "/icons/v2/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/v2/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/v2/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
