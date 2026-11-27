import "server-only";
import { and, count, eq, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { planEntries, recipes } from "@/lib/db/schema";
import { isIsoDay, weekStartFor } from "@/lib/domain/dates";
import { getFamily, getPlan, getPlanEntries } from "@/lib/server/queries";
import { ensurePlan, markPlanChanged, planMeals, recipeHasFish, weekGoal } from "@/lib/server/plan-ops";
import { PLAN_MAX_MEALS } from "@/lib/domain/limits";
import { apiError, apiJson } from "@/lib/server/api";
import { allow } from "@/lib/server/rate-limit";
import type { ApiViewer } from "@/lib/server/api-auth";

const entrySchema = z.object({
  recipeId: z.string().uuid(),
  kind: z.enum(["batch", "fresh"]),
  meals: z.number().int().min(1).max(20).optional(),
  days: z.array(z.number().int().min(0).max(6)).max(7).optional(),
}).strict();

export const weekOf = async (v: ApiViewer, raw: string): Promise<{ week: string; fam: Awaited<ReturnType<typeof getFamily>> } | Response> => {
  if (!isIsoDay(raw)) return apiError(400, "bad_week", "The week must be a date like 2026-12-05 (any day of that week works).");
  const fam = await getFamily(v.familyId);
  return { week: weekStartFor(raw, fam.weekStartDay), fam };
};

const present = (entries: Awaited<ReturnType<typeof getPlanEntries>>) =>
  entries.map((e) => ({ id: e.id, recipeId: e.recipeId, title: e.title, kind: e.kind, meals: e.meals, days: e.days }));

export const readPlan = async (v: ApiViewer, raw: string) => {
  const w = await weekOf(v, raw);
  if (w instanceof Response) return w;
  const plan = await getPlan(v.familyId, w.week);
  const entries = plan ? await getPlanEntries(plan.id) : [];
  const meals = entries.reduce((n, e) => n + e.meals, 0);
  const goal = await weekGoal({ familyId: v.familyId, weekStart: w.week }, w.fam);
  return apiJson(200, { weekStart: w.week, status: plan?.status ?? null, mealsPlanned: meals, mealGoal: goal, mealsToGo: Math.max(0, goal - meals), entries: present(entries), dayZero: "The first day of the plan week is day 0." });
};

export const addPlanEntry = async (v: ApiViewer, raw: string, body: unknown) => {
  const w = await weekOf(v, raw);
  if (w instanceof Response) return w;
  if (!(await allow(`api-plan:${v.userId}`, 120, 3600))) return apiError(429, "rate_limited", "Too many plan changes. Wait and retry.");
  const parsed = entrySchema.safeParse(body);
  if (!parsed.success) return apiError(422, "invalid_entry", "Send { recipeId, kind: \"batch\" | \"fresh\", meals?, days? }.", { details: parsed.error.issues.slice(0, 10).map((i) => ({ path: i.path.join("."), message: i.message })) });
  const [r] = await db.select({ id: recipes.id }).from(recipes).where(and(eq(recipes.id, parsed.data.recipeId), isNull(recipes.archivedAt), isNull(recipes.hiddenAt), or(eq(recipes.private, false), eq(recipes.ownerFamilyId, v.familyId))));
  if (!r) return apiError(404, "recipe_not_found", "That recipe does not exist or is not available.");
  const plan = await ensurePlan(v.familyId, v.userId, w.week);
  const [n] = await db.select({ n: count() }).from(planEntries).where(eq(planEntries.planId, plan.id));
  if (Number(n.n) >= 40) return apiError(409, "plan_full", "A plan holds at most 40 dishes.");
  const newMeals = (parsed.data.days ?? []).length || (parsed.data.meals ?? (parsed.data.kind === "batch" ? 3 : 1));
  if ((await planMeals(plan.id)) + newMeals > PLAN_MAX_MEALS) return apiError(409, "plan_full", `A plan holds at most ${PLAN_MAX_MEALS} meals. Remove a dish first.`);
  const existing = await getPlanEntries(plan.id);
  if (existing.some((e) => e.recipeId === parsed.data.recipeId)) return apiError(409, "already_planned", "That recipe is already in this week's plan.");
  const days = [...new Set(parsed.data.days ?? [])].toSorted((a, b) => a - b);
  const adjusted = parsed.data.kind === "batch" && w.fam.fishOnTheDay && (await recipeHasFish(parsed.data.recipeId));
  const [row] = await db.insert(planEntries).values({
    planId: plan.id, recipeId: parsed.data.recipeId, kind: adjusted ? "fresh" : parsed.data.kind,
    meals: days.length ? days.length : (parsed.data.meals ?? (parsed.data.kind === "batch" ? 3 : 1)), days,
  }).returning({ id: planEntries.id, kind: planEntries.kind, meals: planEntries.meals });
  await markPlanChanged(plan, v.userId, v.name);
  return apiJson(201, { ...row, ...(adjusted ? { note: "Fish is cooked on the day, so it was added as a fresh meal." } : {}) });
};

export const removePlanEntry = async (v: ApiViewer, raw: string, entryId: string) => {
  const w = await weekOf(v, raw);
  if (w instanceof Response) return w;
  const plan = await getPlan(v.familyId, w.week);
  const id = z.string().uuid().safeParse(entryId);
  if (!plan || !id.success) return apiError(404, "not_found", "No such entry in this week.");
  const gone = await db.delete(planEntries).where(and(eq(planEntries.id, id.data), eq(planEntries.planId, plan.id))).returning({ id: planEntries.id });
  if (!gone.length) return apiError(404, "not_found", "No such entry in this week.");
  await markPlanChanged(plan, v.userId, v.name);
  return apiJson(200, { removed: true });
};
