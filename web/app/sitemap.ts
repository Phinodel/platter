import { recipeHref } from "@/lib/domain/slug";
import type { MetadataRoute } from "next";
import { cachedLibrary } from "@/lib/server/queries";
import { SITE_URL } from "@/lib/site";

// The public pages plus every shared recipe (saved links are private and never listed). Cached with the library.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = [
    { url: SITE_URL, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/recipes`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/seasons`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/about`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/signup`, changeFrequency: "yearly", priority: 0.5 },
    { url: `${SITE_URL}/login`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${SITE_URL}/privacy`, changeFrequency: "yearly", priority: 0.2 },
  ];
  const { rs } = await cachedLibrary();
  return [...pages, ...rs.filter((r) => !r.private).slice(0, 49_000).map((r) => ({ url: `${SITE_URL}${recipeHref(r)}`, changeFrequency: "monthly" as const, priority: 0.6 }))];
}
