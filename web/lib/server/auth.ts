import { createNeonAuth } from "@neondatabase/auth/next/server";

// Fail with a readable message when a variable is missing (the usual first-deploy mistake on Vercel).
const need = (name: string): string => {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}. Set it in .env.local or the Vercel project settings.`);
  return v;
};

export const auth = createNeonAuth({
  baseUrl: need("NEON_AUTH_BASE_URL"),
  cookies: { secret: need("NEON_AUTH_COOKIE_SECRET") },
});
