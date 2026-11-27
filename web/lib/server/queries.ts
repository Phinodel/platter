import "server-only";
import { cache } from "react";
import { memo } from "@/lib/server/memo";
import { and, asc, desc, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  favourites, families, familyExcluded, familyRoutineItems, familySubstitutes, householdMembers, ingredientSubstitutes, ingredients, mealPlans, pantryStaples,
  planEntries, produceSeasons, profiles, ratings, recipeIngredients, recipes, customisationIngredients, shoppingItems,
} from "@/lib/db/schema";
import { NO_FAMILY } from "@/lib/server/guest";
import type { RecipeStat } from "@/lib/domain/recipe-sort";
import { buildRecipeCards, type RecipeCard } from "@/lib/domain/cards";
import { addDays, monthOf, todayParis, weekStartFor } from "@/lib/domain/dates";
import { isInSeason, justArrived, leavingSoon } from "@/lib/domain/seasons";
import type { Substitute } from "@/lib/domain/diet";
import type { Unit } from "@/lib/domain/lists";

export type { RecipeCard };

export type Ctx = { familyId: string; userId: string; countryCode: string; weekStart: string };

const numeric = (v: string | null): number | null => (v === null ? null : Number(v));

export const LIBRARY_TAG = "library";

// Shared, rarely-changing data is cached across requests; per-family data (favourites, "Our version",
// history, ratings) is always read fresh. Recipe writes expire the tag (see lib/server/library-cache.ts).
// Next skips caching an entry above about 2 MB, so the library is stored as one recipes entry plus the ingredient
// lines in LINE_SHARDS slices (by recipe id): each slice stays small however many recipes there are.
const LINE_SHARDS = 8;
const LIBRARY_CACHE = { tags: [LIBRARY_TAG], revalidate: 3600 };

const cachedRecipes = memo(
  () => db.select({
    id: recipes.id, slug: recipes.slug, title: recipes.title, type: recipes.type, cuisine: recipes.cuisine, prepMinutes: recipes.prepMinutes,
    servings: recipes.servings, freezerFriendly: recipes.freezerFriendly, batchFriendly: recipes.batchFriendly,
    fridgeDays: recipes.fridgeDays, variantGroupId: recipes.variantGroupId, createdBy: recipes.createdBy,
    ownerFamilyId: recipes.ownerFamilyId, private: recipes.private, sourceUrl: recipes.sourceUrl,
    cookWith: recipes.cookWith, handsOnMinutes: recipes.handsOnMinutes,
    note: sql<string | null>`case when ${recipes.private} then (${recipes.instructions})[1] end`,
  }).from(recipes).where(and(isNull(recipes.archivedAt), isNull(recipes.hiddenAt))),
  ["library-recipes-v1"],
  LIBRARY_CACHE,
);

const cachedLines = memo(
  (shard: number) => db.select({
    recipeId: recipeIngredients.recipeId, ingredientId: recipeIngredients.ingredientId, name: ingredients.name,
    isProduce: ingredients.isProduce, category: ingredients.category, contains: ingredients.contains,
    quantity: recipeIngredients.quantity, unit: recipeIngredients.unit, note: recipeIngredients.note,
    optional: recipeIngredients.optional, proteinPer100g: ingredients.proteinPer100g, pieceGrams: ingredients.pieceGrams,
  }).from(recipeIngredients).innerJoin(ingredients, eq(ingredients.id, recipeIngredients.ingredientId))
    .where(sql`(hashtext(${recipeIngredients.recipeId}::text) & ${LINE_SHARDS - 1}) = ${shard}`)
    .orderBy(asc(recipeIngredients.position)),
  ["library-lines-v1"],
  LIBRARY_CACHE,
);

// Lines of recipes that are archived or hidden come along too; callers only look lines up through the recipes list.
export const cachedLibrary = async () => {
  const [rs, ...slices] = await Promise.all([cachedRecipes(), ...Array.from({ length: LINE_SHARDS }, (_, i) => cachedLines(i))]);
  return { rs, base: slices.flat() };
};

const cachedSeasons = memo(
  (countryCode: string) =>
    db.select({ ingredientId: produceSeasons.ingredientId, months: produceSeasons.months, name: ingredients.name, category: ingredients.category })
      .from(produceSeasons).innerJoin(ingredients, eq(ingredients.id, produceSeasons.ingredientId))
      .where(eq(produceSeasons.countryCode, countryCode)).orderBy(asc(ingredients.name)),
  ["seasons-v1"],
  { tags: ["seasons"], revalidate: 86_400 },
);

const cachedGlobalSubstitutes = memo(
  () =>
    db.select({ ingredientId: ingredientSubstitutes.ingredientId, tag: ingredientSubstitutes.dietTag, id: ingredients.id, name: ingredients.name, category: ingredients.category })
      .from(ingredientSubstitutes).innerJoin(ingredients, eq(ingredients.id, ingredientSubstitutes.substituteId)),
  ["substitutes-v1"],
  { tags: [LIBRARY_TAG], revalidate: 3600 },
);

export const ingredientNames = memo(
  async () => (await db.select({ name: ingredients.name }).from(ingredients).orderBy(ingredients.name)).map((r) => r.name),
  ["ingredient-names-v1"],
  { tags: [LIBRARY_TAG], revalidate: 3600 },
);

// For the "recently added" and "most popular" sorts: when each recipe was added and how many accounts favourited it.
// The same for everyone, so it is cached for 5 minutes (a fresh heart may take that long to move a recipe up).
// Plain rows, not a Map: unstable_cache stores JSON.
const cachedStats = memo(
  async () => {
    const { rows } = await db.execute(sql`select r.id, extract(epoch from r.created_at)::float8 as created, count(distinct f.user_id)::int as favs
      from recipes r left join favourites f on f.recipe_id = r.id where r.archived_at is null and r.hidden_at is null group by r.id`);
    return rows as { id: string; created: number; favs: number }[];
  },
  ["recipe-stats-v1"],
  { tags: [LIBRARY_TAG], revalidate: 300 },
);

export const recipeStats = async (): Promise<Map<string, RecipeStat>> =>
  new Map((await cachedStats()).map((r) => [r.id, { createdAt: r.created, favs: r.favs }]));

// "N recipes · M from you" for page headers, from the cached library: no card building, no per-family queries.
export const libraryCounts = async (familyId: string, userId: string) => {
  const { rs } = await cachedLibrary();
  const visible = rs.filter((r) => !r.private || r.ownerFamilyId === familyId);
  return { total: visible.length, mine: visible.filter((r) => r.createdBy === userId).length };
};

export const loadRecipeCards = async (ctx: Ctx): Promise<RecipeCard[]> => {
  const past = { from: addDays(ctx.weekStart, -7 * 26), to: addDays(ctx.weekStart, -7) };
  const [{ rs, base }, seasons, overrides, favs, cooked, thumbs, left] = await Promise.all([
    cachedLibrary(),
    cachedSeasons(ctx.countryCode),
    db.select().from(customisationIngredients).where(eq(customisationIngredients.familyId, ctx.familyId)),
    db.select({ recipeId: favourites.recipeId, userId: favourites.userId }).from(favourites)
      .innerJoin(profiles, eq(profiles.id, favourites.userId)).where(eq(profiles.familyId, ctx.familyId)),
    db.select({ recipeId: planEntries.recipeId, weekStart: mealPlans.weekStart }).from(planEntries)
      .innerJoin(mealPlans, eq(mealPlans.id, planEntries.planId))
      .where(and(eq(mealPlans.familyId, ctx.familyId), gte(mealPlans.weekStart, past.from), lte(mealPlans.weekStart, past.to))),
    db.select({ recipeId: planEntries.recipeId, value: ratings.value }).from(ratings)
      .innerJoin(planEntries, eq(planEntries.id, ratings.planEntryId))
      .innerJoin(mealPlans, eq(mealPlans.id, planEntries.planId))
      .where(eq(mealPlans.familyId, ctx.familyId)),
    ctx.familyId === NO_FAMILY ? [] : db.select({ id: familyExcluded.ingredientId }).from(familyExcluded).where(eq(familyExcluded.familyId, ctx.familyId)),
  ]);

  return buildRecipeCards({
    viewerId: ctx.userId,
    month: monthOf(ctx.weekStart),
    lastWeek: addDays(ctx.weekStart, -7),
    twoWeeksAgo: addDays(ctx.weekStart, -14),
    // Private recipes (saved links) are only ever shown to the family that owns them.
    recipes: rs.filter((r) => !r.private || r.ownerFamilyId === ctx.familyId),
    base: base.map((b) => ({ ...b, quantity: numeric(b.quantity), proteinPer100g: numeric(b.proteinPer100g) })),
    excluded: new Set(left.map((x) => x.id)),
    fishRule: (await getFamily(ctx.familyId)).fishOnTheDay,
    overrides: overrides.map((o) => ({ recipeId: o.recipeId, ingredientId: o.ingredientId, quantity: numeric(o.quantity), unit: o.unit as Unit | null, removed: o.removed })),
    seasons,
    favourites: favs,
    ratings: thumbs,
    cooked,
  });
};

// Global substitutes, overlaid with the family's own (a family only ever changes its own).
export const loadSubstitutes = async (familyId: string): Promise<Map<string, Map<string, Substitute>>> => {
  const cols = { id: ingredients.id, name: ingredients.name, category: ingredients.category };
  const [global, own] = await Promise.all([
    cachedGlobalSubstitutes(),
    familyId === NO_FAMILY ? [] : db.select({ ingredientId: familySubstitutes.ingredientId, tag: familySubstitutes.dietTag, ...cols })
      .from(familySubstitutes).innerJoin(ingredients, eq(ingredients.id, familySubstitutes.substituteId))
      .where(eq(familySubstitutes.familyId, familyId)),
  ]);
  const out = new Map<string, Map<string, Substitute>>();
  for (const r of [...global, ...own]) {
    const m = out.get(r.ingredientId) ?? new Map<string, Substitute>();
    m.set(r.tag, { id: r.id, name: r.name, category: r.category });
    out.set(r.ingredientId, m);
  }
  return out;
};

// A guest who has not saved anything yet has no family row: show defaults instead of creating one.
const GUEST_DEFAULTS = { id: NO_FAMILY, name: "Guest", countryCode: "FR", weekStartDay: 6, weeklyMealTarget: null, inviteCode: null, inviteCreatedAt: new Date(0), guestToken: null, batchDay: null, batchStartMinutes: 660, burners: 4, maxParallel: 3, kitchenExtras: ["oven"], fishOnTheDay: true, createdAt: new Date(0) };

export const getFamily = cache(async (familyId: string): Promise<typeof families.$inferSelect> => {
  if (familyId === NO_FAMILY) return GUEST_DEFAULTS;
  const [f] = await db.select().from(families).where(eq(families.id, familyId));
  return f;
});

export const getMembers = cache((familyId: string) =>
  db.select().from(householdMembers).where(eq(householdMembers.familyId, familyId)).orderBy(asc(householdMembers.name)));

export const getFamilyProfiles = (familyId: string) => db.select().from(profiles).where(eq(profiles.familyId, familyId));

export const getPlan = async (familyId: string, weekStart: string) => {
  const [p] = await db.select().from(mealPlans).where(and(eq(mealPlans.familyId, familyId), eq(mealPlans.weekStart, weekStart)));
  return p ?? null;
};

export const getPlanEntries = (planId: string) =>
  db.select({
    id: planEntries.id, recipeId: planEntries.recipeId, kind: planEntries.kind, meals: planEntries.meals, days: planEntries.days,
    title: recipes.title, archivedAt: sql<Date | null>`coalesce(${recipes.archivedAt}, ${recipes.hiddenAt})`, type: recipes.type, servings: recipes.servings, prepMinutes: recipes.prepMinutes,
  }).from(planEntries).innerJoin(recipes, eq(recipes.id, planEntries.recipeId))
    .where(eq(planEntries.planId, planId)).orderBy(asc(planEntries.kind), desc(planEntries.createdAt));

export const getHistory = async (familyId: string, userId: string, currentWeek: string) => {
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(currentWeek, -7 * i));
  const plans = await db.select().from(mealPlans).where(and(eq(mealPlans.familyId, familyId), inArray(mealPlans.weekStart, weeks)));
  const entries = plans.length
    ? await db.select({ id: planEntries.id, planId: planEntries.planId, recipeId: planEntries.recipeId, kind: planEntries.kind, meals: planEntries.meals, title: recipes.title, archived: sql<Date | null>`coalesce(${recipes.archivedAt}, ${recipes.hiddenAt})` })
      .from(planEntries).innerJoin(recipes, eq(recipes.id, planEntries.recipeId))
      .where(inArray(planEntries.planId, plans.map((p) => p.id)))
    : [];
  const mine = entries.length
    ? await db.select().from(ratings).where(and(eq(ratings.userId, userId), inArray(ratings.planEntryId, entries.map((e) => e.id))))
    : [];
  const ratingOf = new Map(mine.map((m) => [m.planEntryId, m.value]));
  const entriesByPlan = Map.groupBy(entries, (e) => e.planId);
  const planByWeek = new Map(plans.map((p) => [p.weekStart, p]));
  return weeks.map((w) => {
    const plan = planByWeek.get(w) ?? null;
    return {
      weekStart: w,
      plan,
      entries: (plan ? entriesByPlan.get(plan.id) ?? [] : []).map((e) => ({ ...e, myRating: ratingOf.get(e.id) ?? 0 })),
    };
  });
};

export const getSeasonalNow = async (countryCode: string, month: number) => {
  const rows = await cachedSeasons(countryCode);
  return rows
    .filter((r) => isInSeason(r.months, month))
    .map((r) => ({ name: r.name, category: r.category, months: r.months, arrived: justArrived(r.months, month), leaving: leavingSoon(r.months, month) }));
};

export const getSeasonTable = (countryCode: string) => cachedSeasons(countryCode);

// The family's weekly routine items (fruit, dairy, breakfast things...) get a row on every plan's list, so they can be ticked off like the rest.
export const getShoppingItems = async (planId: string, familyId: string) => {
  const routine = familyId === NO_FAMILY ? [] : await db.select().from(familyRoutineItems).where(eq(familyRoutineItems.familyId, familyId));
  if (routine.length) {
    await db.insert(shoppingItems).values(routine.map((r) => ({ planId, routineItemId: r.id, isManual: true, label: r.amount ? `${r.label} (${r.amount})` : r.label, category: r.category }))).onConflictDoNothing();
    await Promise.all(routine.map((r) => db.update(shoppingItems).set({ label: r.amount ? `${r.label} (${r.amount})` : r.label, category: r.category })
      .where(and(eq(shoppingItems.planId, planId), eq(shoppingItems.routineItemId, r.id)))));
  }
  return db.select().from(shoppingItems).where(eq(shoppingItems.planId, planId));
};

export const getPantry = (familyId: string) =>
  db.select({ ingredientId: pantryStaples.ingredientId, name: ingredients.name, category: ingredients.category })
    .from(pantryStaples).innerJoin(ingredients, eq(ingredients.id, pantryStaples.ingredientId))
    .where(eq(pantryStaples.familyId, familyId)).orderBy(asc(ingredients.name));

// The week the family is busy with: next week once it has dishes (or while this week is empty), else this week.
// Home, the Plan tab, the Shopping tab and "Add to plan" all use it, so they never disagree about which plan is "the" plan.
export const workingWeek = async (familyId: string, weekStartDay: number): Promise<string> => {
  const current = weekStartFor(todayParis(), weekStartDay);
  const next = addDays(current, 7);
  if (familyId === NO_FAMILY) return next;
  const rows = await db.selectDistinct({ w: mealPlans.weekStart }).from(planEntries).innerJoin(mealPlans, eq(mealPlans.id, planEntries.planId))
    .where(and(eq(mealPlans.familyId, familyId), inArray(mealPlans.weekStart, [current, next])));
  const has = new Set(rows.map((r) => r.w));
  return has.has(next) || !has.has(current) ? next : current;
};
