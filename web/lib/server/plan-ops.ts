import "server-only";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  familySubstitutes, ingredients, mealPlans, notifications, pantryStaples, planApprovals, planComments, planEntries, profiles, ratings,
} from "@/lib/db/schema";
import { addDays, isIsoDay, weekStartFor } from "@/lib/domain/dates";
import { DEFAULT_GOAL, fillPlan, pickDessert } from "@/lib/domain/fill";
import { nameCandidates, normaliseName } from "@/lib/domain/ingredient-line";
import { FISH_CONDIMENTS, inferContains } from "@/lib/domain/allergens";
import { DIET_TAGS } from "@/lib/domain/lists";
import { shuffle, toFillCand, weekMeals } from "@/lib/domain/plan";
import { PLAN_FULL, PLAN_MAX_MEALS } from "@/lib/domain/limits";
import { UserError } from "@/lib/domain/action-result";
import { getFamily, getFamilyProfiles, getPlan, getPlanEntries, loadRecipeCards } from "@/lib/server/queries";

type Fam = { id: string; countryCode: string; weeklyMealTarget: number | null };
type Plan = { id: string; familyId: string; weekStart: string; status: string };
type Viewer = { userId: string; name: string };

// A burst of edits makes one "changed" notification per person, not one per click.
export const notifyOthers = async (familyId: string, actorId: string, type: string, payload: Record<string, unknown>) => {
  let ids = (await getFamilyProfiles(familyId)).filter((p) => p.id !== actorId).map((p) => p.id);
  if (!ids.length) return;
  if (type === "plan_changed") {
    const bumped = await db.update(notifications).set({ payload, createdAt: new Date() })
      .where(and(inArray(notifications.userId, ids), eq(notifications.type, type), isNull(notifications.readAt), sql`${notifications.payload}->>'planId' = ${String(payload.planId)}`))
      .returning({ userId: notifications.userId });
    const done = new Set(bumped.map((b) => b.userId));
    ids = ids.filter((id) => !done.has(id));
  }
  if (ids.length) await db.insert(notifications).values(ids.map((userId) => ({ userId, type, payload })));
};

export const sharePlan = async (plan: Plan, actorId: string, actorName: string) => {
  if (plan.status === "shared") return;
  await db.update(mealPlans).set({ status: "shared" }).where(eq(mealPlans.id, plan.id));
  await notifyOthers(plan.familyId, actorId, "plan_shared", { planId: plan.id, weekStart: plan.weekStart, by: actorName });
};

export const markPlanChanged = async (plan: Plan, actorId: string, actorName: string) => {
  if (plan.status !== "shared") return;
  await notifyOthers(plan.familyId, actorId, "plan_changed", { planId: plan.id, weekStart: plan.weekStart, by: actorName });
};

export const toggleApproval = async (plan: Plan, userId: string) => {
  const [row] = await db.select().from(planApprovals).where(and(eq(planApprovals.planId, plan.id), eq(planApprovals.userId, userId)));
  await (row
    ? db.delete(planApprovals).where(and(eq(planApprovals.planId, plan.id), eq(planApprovals.userId, userId)))
    : db.insert(planApprovals).values({ planId: plan.id, userId }));
};

export const addComment = async (plan: Plan, userId: string, actorName: string, body: string) => {
  await db.insert(planComments).values({ planId: plan.id, userId, body });
  await notifyOthers(plan.familyId, userId, "plan_comment", { planId: plan.id, weekStart: plan.weekStart, by: actorName, excerpt: body.slice(0, 120) });
};

export const planApprovers = (planId: string) =>
  db.select({ userId: planApprovals.userId, name: profiles.displayName }).from(planApprovals)
    .innerJoin(profiles, eq(profiles.id, planApprovals.userId)).where(eq(planApprovals.planId, planId));

export const listComments = (planId: string) =>
  db.select({ id: planComments.id, body: planComments.body, createdAt: planComments.createdAt, name: profiles.displayName, userId: planComments.userId })
    .from(planComments).innerJoin(profiles, eq(profiles.id, planComments.userId)).where(eq(planComments.planId, planId)).orderBy(planComments.createdAt);

const entriesOfWeek = async (familyId: string, weekStart: string) => {
  const [p] = await db.select({ id: mealPlans.id }).from(mealPlans).where(and(eq(mealPlans.familyId, familyId), eq(mealPlans.weekStart, weekStart)));
  return p ? getPlanEntries(p.id) : [];
};

// How many meals the week should hold: the family's goal, else last week's count, else a sensible default.
export const weekGoal = async (plan: { familyId: string; weekStart: string }, fam: { weeklyMealTarget: number | null }): Promise<number> =>
  fam.weeklyMealTarget ?? (weekMeals(await entriesOfWeek(plan.familyId, addDays(plan.weekStart, -7))) || DEFAULT_GOAL);

export const planMeals = async (planId: string): Promise<number> => {
  const [r] = await db.select({ n: sql<number>`coalesce(sum(${planEntries.meals}), 0)::int` }).from(planEntries).where(eq(planEntries.planId, planId));
  return r.n;
};

// A plan holds at most PLAN_MAX_MEALS meals. ponytail: two people adding in the same instant can overshoot by a dish.
export const assertRoom = async (planId: string, extra: number) => {
  if ((await planMeals(planId)) + extra > PLAN_MAX_MEALS) throw new UserError(PLAN_FULL);
};

// Adds suggestions until the week's meals are all planned (mains first, one dessert if there is room).
export const addSuggestions = async (plan: Plan, viewer: Viewer, fam: Fam): Promise<number> => {
  const entries = await getPlanEntries(plan.id);
  const remaining = Math.min(await weekGoal(plan, fam), PLAN_MAX_MEALS) - weekMeals(entries);
  if (remaining <= 0) return 0;
  const cards = await loadRecipeCards({ familyId: plan.familyId, userId: viewer.userId, countryCode: fam.countryCode, weekStart: plan.weekStart });
  const taken = new Set(entries.map((e) => e.recipeId));
  const cands = shuffle(cards.map(toFillCand));
  const dessert = remaining >= 4 && !entries.some((e) => e.type === "dessert") ? pickDessert(cands, taken) : null;
  const mains = fillPlan(cands, remaining - (dessert ? 1 : 0), new Set([...taken, ...(dessert ? [dessert.recipeId] : [])]));
  const picks = dessert ? [...mains, dessert] : mains;
  if (picks.length) {
    await db.insert(planEntries).values(picks.map((p) => ({ planId: plan.id, recipeId: p.recipeId, kind: p.kind, meals: p.meals })));
    await markPlanChanged(plan, viewer.userId, viewer.name);
  }
  return picks.length;
};

export const setRating = (entryId: string, userId: string, value: -1 | 0 | 1) =>
  value === 0
    ? db.delete(ratings).where(and(eq(ratings.userId, userId), eq(ratings.planEntryId, entryId)))
    : db.insert(ratings).values({ userId, planEntryId: entryId, value })
      .onConflictDoUpdate({ target: [ratings.userId, ratings.planEntryId], set: { value } });

export const togglePantry = async (familyId: string, ingredientId: string) => {
  const [row] = await db.select().from(pantryStaples).where(and(eq(pantryStaples.familyId, familyId), eq(pantryStaples.ingredientId, ingredientId)));
  await (row
    ? db.delete(pantryStaples).where(and(eq(pantryStaples.familyId, familyId), eq(pantryStaples.ingredientId, ingredientId)))
    : db.insert(pantryStaples).values({ familyId, ingredientId }));
};

// Substitutes are personal: they only ever change this family's list, never the shared one.
export const setSubstitute = async (familyId: string, ingredientId: string, tag: string, substituteName: string, guard?: (n: number) => Promise<void>) => {
  if (!(DIET_TAGS as readonly string[]).includes(tag)) throw new UserError("Pick one of the diets from the list.");
  const name = normaliseName(substituteName);
  if (!name) throw new UserError("Name the substitute.");
  const [found] = await db.select({ id: ingredients.id }).from(ingredients).where(inArray(ingredients.name, nameCandidates(name)));
  if (!found) await guard?.(1);
  const subId = found?.id ?? (await db.insert(ingredients).values({ name, category: "other", contains: inferContains(name) }).returning({ id: ingredients.id }))[0].id;
  if (subId === ingredientId) throw new UserError("A substitute has to be a different ingredient.");
  await db.insert(familySubstitutes).values({ familyId, ingredientId, dietTag: tag, substituteId: subId })
    .onConflictDoUpdate({ target: [familySubstitutes.familyId, familySubstitutes.ingredientId, familySubstitutes.dietTag], set: { substituteId: subId } });
};

export const unreadCount = async (userId: string) => {
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(notifications).where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
  return r?.n ?? 0;
};

export const listNotifications = (userId: string) =>
  db.select().from(notifications).where(eq(notifications.userId, userId)).orderBy(desc(notifications.createdAt)).limit(50);

export const markAllRead = (userId: string) =>
  db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));

export const ensurePlan = async (familyId: string, userId: string, weekStartInput: string) => {
  if (!isIsoDay(weekStartInput)) throw new Error("Bad week");
  const fam = await getFamily(familyId);
  const weekStart = weekStartFor(weekStartInput, fam.weekStartDay);
  await db.insert(mealPlans).values({ familyId, weekStart, createdBy: userId }).onConflictDoNothing();
  const plan = await getPlan(familyId, weekStart);
  if (!plan) throw new Error("Plan missing");
  return plan;
}

// Fish and shellfish are cooked on the day, so a dish that has them is never a batch dish.
export const recipeHasFish = async (recipeId: string): Promise<boolean> => {
  const res = await db.execute(sql`select exists(select 1 from recipe_ingredients ri join ingredients i on i.id = ri.ingredient_id
    where ri.recipe_id = ${recipeId} and i.contains && array['fish', 'shellfish']::text[] and i.name !~* ${FISH_CONDIMENTS}) as fish`);
  return (res.rows[0] as { fish: boolean }).fish;
};

// Shopping rows (ticks, manual and weekly items) only matter for the plan being worked on and the one before it.
// The list itself is rebuilt from the plan, so older rows can go. The cut-off is 13 days back: the previous week starts 7 to 13 days ago, whatever day the family's week starts on.
export const pruneOldShopping = async (today: string): Promise<number> => {
  const res = await db.execute(sql`delete from shopping_items where plan_id in (select id from meal_plans where week_start < ${addDays(today, -13)}::date)`);
  return res.rowCount ?? 0;
};
