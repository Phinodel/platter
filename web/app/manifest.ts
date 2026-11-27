import type { MetadataRoute } from "next";
import { SITE_DESCRIPTION } from "@/lib/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Platter",
    short_name: "Platter",
    description: SITE_DESCRIPTION,
    id: "/",
    lang: "en",
    categories: ["food", "lifestyle", "productivity"],
    start_url: "/",
    display: "standalone",
    background_color: "#f6f6f4",
    theme_color: "#5f6e35",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
