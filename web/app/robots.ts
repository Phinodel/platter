import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Public pages and recipes only; everything personal stays out of search results.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/plan", "/settings", "/family", "/admin", "/join/", "/share/", "/notifications", "/shopping", "/verify", "/reset-password", "/forgot-password", "/recipes/new", "/recipes/*/edit", "/recipes/*/customise"] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
