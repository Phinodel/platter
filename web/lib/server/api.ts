import "server-only";
import type { z } from "zod";
export { apiRecipeSchema } from "@/lib/domain/recipe-api";
import { CONTAINS_FLAGS, CUISINES, INGREDIENT_CATEGORIES, RECIPE_TYPES, UNITS } from "@/lib/domain/lists";
import { authenticate, type ApiViewer } from "@/lib/server/api-auth";
import { allow } from "@/lib/server/rate-limit";

export const apiError = (status: number, code: string, message: string, extra?: Record<string, unknown>) =>
  Response.json({ error: { code, message }, ...extra }, { status, headers: { "cache-control": "no-store" } });

export const apiJson = (status: number, body: unknown) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

// Bearer token required; every token gets 600 calls an hour in total.
export const requireApiViewer = async (request: Request): Promise<ApiViewer | Response> => {
  const v = await authenticate(request);
  if (!v) return apiError(401, "unauthorized", "Missing or invalid token. Send `Authorization: Bearer pl_…` (create one in Platter under Account settings).");
  if (!(await allow(`api:${v.tokenId}`, 600, 3600))) return apiError(429, "rate_limited", "Too many requests. Wait and retry.");
  return v;
};

export const readJson = async (request: Request): Promise<{ ok: true; body: unknown } | { ok: false; res: Response }> => {
  const text = await request.text();
  if (text.length > 200_000) return { ok: false, res: apiError(413, "too_large", "Body is limited to 200 KB.") };
  try {
    return { ok: true, body: JSON.parse(text) };
  } catch {
    return { ok: false, res: apiError(400, "bad_json", "Body must be valid JSON.") };
  }
};

export const issues = (e: z.ZodError) => e.issues.slice(0, 20).map((i) => ({ path: i.path.join("."), message: i.message }));

export const META = {
  recipeTypes: RECIPE_TYPES, cuisines: CUISINES, units: UNITS, ingredientCategories: INGREDIENT_CATEGORIES, containsFlags: CONTAINS_FLAGS,
  limits: { title: 200, servings: [1, 100], prepMinutes: [0, 1440], fridgeDays: [0, 60], steps: [3, 100], stepLength: [15, 2000], ingredients: 150, newIngredientsPerRecipe: 25, planMeals: 30, planDishes: 40, ingredientName: 120, note: 200, quantity: [0, 100000], body: "200 KB" },
  rate: { createPerHour: 60, createPerDay: 200, requestsPerHour: 600 },
} as const;
