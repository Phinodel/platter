import "server-only";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import * as S from "@/lib/db/schema";

const nameOf = (rows: { id: string; name: string }[]) => new Map(rows.map((r) => [r.id, r.name]));

// Everything we hold about a person and their family, as plain JSON (privacy: "download my data").
// Never includes password hashes (they live in Neon Auth) or API token secrets (only a hash is stored).
export const exportAccountData = async (userId: string, familyId: string) => {
  const [[family], [profile], members, excluded, pantry, routine, ownRecipes, versions, versionLines, ownSubs, plans, favs, myRatings, notes, tokens, reports, myComments, myApprovals] = await Promise.all([
    db.select().from(S.families).where(eq(S.families.id, familyId)),
    db.select().from(S.profiles).where(eq(S.profiles.id, userId)),
    db.select().from(S.householdMembers).where(eq(S.householdMembers.familyId, familyId)),
    db.select({ id: S.familyExcluded.ingredientId }).from(S.familyExcluded).where(eq(S.familyExcluded.familyId, familyId)),
    db.select({ id: S.pantryStaples.ingredientId }).from(S.pantryStaples).where(eq(S.pantryStaples.familyId, familyId)),
    db.select().from(S.familyRoutineItems).where(eq(S.familyRoutineItems.familyId, familyId)),
    db.select().from(S.recipes).where(and(eq(S.recipes.ownerFamilyId, familyId), isNull(S.recipes.archivedAt))),
    db.select().from(S.recipeCustomisations).where(eq(S.recipeCustomisations.familyId, familyId)),
    db.select().from(S.customisationIngredients).where(eq(S.customisationIngredients.familyId, familyId)),
    db.select().from(S.familySubstitutes).where(eq(S.familySubstitutes.familyId, familyId)),
    db.select().from(S.mealPlans).where(eq(S.mealPlans.familyId, familyId)).orderBy(S.mealPlans.weekStart),
    db.select({ id: S.favourites.recipeId }).from(S.favourites).where(eq(S.favourites.userId, userId)),
    db.select().from(S.ratings).where(eq(S.ratings.userId, userId)),
    db.select().from(S.notifications).where(eq(S.notifications.userId, userId)),
    db.select({ name: S.apiTokens.name, prefix: S.apiTokens.prefix, createdAt: S.apiTokens.createdAt, lastUsedAt: S.apiTokens.lastUsedAt, revokedAt: S.apiTokens.revokedAt }).from(S.apiTokens).where(eq(S.apiTokens.userId, userId)),
    db.select().from(S.recipeReports).where(eq(S.recipeReports.reporterId, userId)),
    db.select().from(S.planComments).where(eq(S.planComments.userId, userId)),
    db.select().from(S.planApprovals).where(eq(S.planApprovals.userId, userId)),
  ]);

  const planIds = plans.map((p) => p.id);
  const [entries, shopping] = planIds.length
    ? await Promise.all([
        db.select().from(S.planEntries).where(inArray(S.planEntries.planId, planIds)),
        db.select().from(S.shoppingItems).where(inArray(S.shoppingItems.planId, planIds)),
      ])
    : [[], []];

  const recipeIds = [...new Set([...ownRecipes.map((r) => r.id), ...entries.map((e) => e.recipeId), ...favs.map((f) => f.id), ...versions.map((v) => v.recipeId)])];
  const [recipeTitles, lines] = recipeIds.length
    ? await Promise.all([
        db.select({ id: S.recipes.id, name: S.recipes.title }).from(S.recipes).where(inArray(S.recipes.id, recipeIds)),
        db.select({ recipeId: S.recipeIngredients.recipeId, ingredientId: S.recipeIngredients.ingredientId, quantity: S.recipeIngredients.quantity, unit: S.recipeIngredients.unit, note: S.recipeIngredients.note, optional: S.recipeIngredients.optional })
          .from(S.recipeIngredients).where(inArray(S.recipeIngredients.recipeId, ownRecipes.map((r) => r.id).length ? ownRecipes.map((r) => r.id) : ["00000000-0000-0000-0000-000000000000"])),
      ])
    : [[], []];
  const ingredientIds = [...new Set([
    ...lines.map((l) => l.ingredientId), ...versionLines.map((l) => l.ingredientId), ...excluded.map((e) => e.id), ...pantry.map((p) => p.id),
    ...ownSubs.flatMap((s) => [s.ingredientId, s.substituteId]), ...shopping.flatMap((s) => (s.ingredientId ? [s.ingredientId] : [])),
  ])];
  const ingredientNames = nameOf(ingredientIds.length ? await db.select({ id: S.ingredients.id, name: S.ingredients.name }).from(S.ingredients).where(inArray(S.ingredients.id, ingredientIds)) : []);
  const recipeName = nameOf(recipeTitles);
  const ing = (id: string) => ingredientNames.get(id) ?? id;

  return {
    exportedAt: new Date().toISOString(),
    note: "Everything Platter stores about you and your family. Passwords are kept by the sign-in service and are not part of this file.",
    account: { displayName: profile?.displayName ?? null, userId },
    family: family && {
      name: family.name, country: family.countryCode, weekStartDay: family.weekStartDay, weeklyMealTarget: family.weeklyMealTarget, fishOnTheDay: family.fishOnTheDay,
      kitchen: { burners: family.burners, maxParallel: family.maxParallel, batchDay: family.batchDay, batchStartMinutes: family.batchStartMinutes, extras: family.kitchenExtras },
      createdAt: family.createdAt,
    },
    householdMembers: members.map((m) => ({ name: m.name, portion: Number(m.portion), dietTags: m.dietTags, proteinTarget: m.proteinTarget, proteinOther: m.proteinOther })),
    leaveOut: excluded.map((e) => ing(e.id)),
    pantryStaples: pantry.map((p) => ing(p.id)),
    weeklyRoutineItems: routine.map((r) => ({ label: r.label, amount: r.amount, category: r.category })),
    personalSubstitutes: ownSubs.map((s) => ({ ingredient: ing(s.ingredientId), diet: s.dietTag, substitute: ing(s.substituteId) })),
    recipes: ownRecipes.map((r) => ({
      title: r.title, private: r.private, servings: r.servings, prepMinutes: r.prepMinutes, type: r.type, cuisine: r.cuisine,
      freezerFriendly: r.freezerFriendly, batchFriendly: r.batchFriendly, fridgeDays: r.fridgeDays, sourceUrl: r.sourceUrl, credit: r.credit, instructions: r.instructions,
      ingredients: lines.filter((l) => l.recipeId === r.id).map((l) => ({ name: ing(l.ingredientId), quantity: l.quantity === null ? null : Number(l.quantity), unit: l.unit, note: l.note, optional: l.optional })),
    })),
    ourVersions: versions.map((v) => ({
      recipe: recipeName.get(v.recipeId) ?? v.recipeId, note: v.note,
      changes: versionLines.filter((l) => l.recipeId === v.recipeId).map((l) => ({ ingredient: ing(l.ingredientId), quantity: l.quantity === null ? null : Number(l.quantity), unit: l.unit, removed: l.removed })),
    })),
    mealPlans: plans.map((p) => ({
      weekStart: p.weekStart, status: p.status, extraPeople: p.extraPeople,
      dishes: entries.filter((e) => e.planId === p.id).map((e) => ({ recipe: recipeName.get(e.recipeId) ?? e.recipeId, kind: e.kind, meals: e.meals, eveningsEaten: e.days })),
      shoppingChecks: shopping.filter((s) => s.planId === p.id).map((s) => ({ item: s.label ?? (s.ingredientId ? ing(s.ingredientId) : null), unit: s.unit, manual: s.isManual, checked: s.checked })),
      myComments: myComments.filter((c) => c.planId === p.id).map((c) => ({ body: c.body, at: c.createdAt })),
      iApproved: myApprovals.some((a) => a.planId === p.id),
    })),
    favourites: favs.map((f) => recipeName.get(f.id) ?? f.id),
    myRatings: myRatings.map((r) => ({ value: r.value, dish: entries.find((e) => e.id === r.planEntryId)?.recipeId ? recipeName.get(entries.find((e) => e.id === r.planEntryId)!.recipeId) : null })),
    notifications: notes.map((n) => ({ type: n.type, payload: n.payload, readAt: n.readAt, at: n.createdAt })),
    aiAccessTokens: tokens,
    reportsIFiled: reports.map((r) => ({ recipeId: r.recipeId, reason: r.reason, note: r.note, at: r.createdAt })),
  };
};
