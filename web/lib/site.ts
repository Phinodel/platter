// The public address, used for canonical links, share cards and the sitemap. Same fallbacks as the reset-password links.
export const SITE_URL = (process.env.SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")).replace(/\/$/, "");

export const SITE_NAME = "Platter";
export const SITE_TAGLINE = "Weekly meal planner for batch cooking";
export const SITE_DESCRIPTION = "Plan the week’s meals in five minutes: a few big dishes cooked ahead, a few quick fresh meals, one menu shared with your family and one tidy shopping list scaled to who is eating, with seasonal produce and diet swaps built in.";

// For pages that belong to one person or one family: keep them out of search results and link previews.
export const PRIVATE_PAGE = { robots: { index: false, follow: false } } as const;
