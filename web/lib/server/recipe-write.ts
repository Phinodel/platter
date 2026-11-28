import { freeSlug, renameSlug } from "@/lib/server/slug";
import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { customisationIngredients, ingredients, recipeCustomisations, recipeIngredients, recipes } from "@/lib/db/schema";
import type { IngredientRow, RecipeDraft } from "@/lib/domain/recipe-draft";
import { DUP_OVERLAP_MIN, DUP_TITLE_MIN, ingredientOverlap, matchCandidates, sharedDishWord, type Match } from "@/lib/domain/duplicates";
import { canonicalIngredient, nameCandidates, normaliseName } from "@/lib/domain/ingredient-line";
import { diffToOverrides, withRemovals } from "@/lib/domain/customisation";
import { inferContains } from "@/lib/domain/allergens";
import { inferProtein } from "@/lib/domain/protein";
import { cachedLibrary } from "@/lib/server/queries";
import { uniqueBy } from "@/lib/domain/collections";
import { MAX_NEW_INGREDIENTS_PER_HOUR, MAX_NEW_INGREDIENTS_PER_SAVE } from "@/lib/domain/limits";
import { UserError } from "@/lib/domain/action-result";
import { allow } from "@/lib/server/rate-limit";

type Executor = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

// Called with the number of brand-new ingredients a save would create. Everyone shares one ingredient list, so
// a person can only add so many unknown names at once and per hour (typos and junk bloat it for everybody).
export type NewIngredientGuard = (n: number) => Promise<void>;
export const newIngredientGuard = (userId: string): NewIngredientGuard => async (n) => {
  if (n > MAX_NEW_INGREDIENTS_PER_SAVE) throw new UserError(`${n} of these ingredients are new to us (the limit is ${MAX_NEW_INGREDIENTS_PER_SAVE} at once). Check the spelling, or use the usual names.`);
  if (!(await allow(`new-ingredient:${userId}`, MAX_NEW_INGREDIENTS_PER_HOUR, 3600, n))) throw new UserError("You’ve added a lot of new ingredients this hour. Try again a little later.");
};

const lookupIds = async (ex: Executor, names: string[]): Promise<Map<string, string>> => {
  const cands = [...new Set(names.flatMap(nameCandidates))];
  const rows = cands.length ? await ex.select({ id: ingredients.id, name: ingredients.name }).from(ingredients).where(inArray(ingredients.name, cands)) : [];
  return new Map(rows.map((r) => [r.name, r.id]));
};

const idFor = (ids: ReadonlyMap<string, string>, name: string): string | null =>
  nameCandidates(name).map((c) => ids.get(c)).find((id) => id !== undefined) ?? null;

export const resolveIngredients = async (ex: Executor, input: IngredientRow[], create: boolean, guard?: NewIngredientGuard) => {
  const rows = input.map(canonicalIngredient);
  const known = await lookupIds(ex, rows.map((r) => r.name));
  if (create) {
    const missing = uniqueBy(rows.filter((r) => idFor(known, r.name) === null), (r) => normaliseName(r.name));
    if (missing.length) {
      await guard?.(missing.length);
      await ex.insert(ingredients)
        .values(missing.map((r) => { const p = inferProtein(r.name); return { name: normaliseName(r.name), category: r.category, contains: inferContains(r.name, r.contains), proteinPer100g: p.protein === null ? null : String(p.protein), pieceGrams: p.piece }; }))
        .onConflictDoNothing();
    }
  }
  const ids = create ? await lookupIds(ex, rows.map((r) => r.name)) : known;
  return rows.map((row) => {
    const ingredientId = idFor(ids, row.name);
    return { row, ingredientId, key: ingredientId ?? `new:${normaliseName(row.name)}` };
  });
};

const writeBaseIngredients = async (ex: Executor, recipeId: string, rows: { row: IngredientRow; ingredientId: string | null }[]) => {
  await ex.delete(recipeIngredients).where(eq(recipeIngredients.recipeId, recipeId));
  const values = rows.flatMap((r, position) => (r.ingredientId ? [{ ...r, ingredientId: r.ingredientId, position }] : []));
  const unique = uniqueBy(values, (v) => v.ingredientId);
  if (unique.length) {
    await ex.insert(recipeIngredients).values(unique.map((v) => ({
      recipeId,
      ingredientId: v.ingredientId,
      quantity: v.row.quantity === null ? null : String(v.row.quantity),
      unit: v.row.unit,
      note: v.row.note,
      optional: v.row.optional,
      position: v.position,
    })));
  }
};

const recipeFields = (d: RecipeDraft) => ({
  title: d.title, servings: d.servings, prepMinutes: d.prepMinutes, type: d.type, cuisine: d.cuisine,
  freezerFriendly: d.freezerFriendly, batchFriendly: d.batchFriendly, fridgeDays: d.fridgeDays, sourceUrl: d.sourceUrl, instructions: d.instructions,
  cookWith: d.cookWith, handsOnMinutes: d.handsOnMinutes,
});

const joinVariantGroup = async (tx: Parameters<Parameters<typeof db.transaction>[0]>[0], targetId: string): Promise<string> => {
  const [target] = await tx.select({ g: recipes.variantGroupId }).from(recipes).where(eq(recipes.id, targetId));
  if (target?.g) return target.g;
  const group = randomUUID();
  await tx.update(recipes).set({ variantGroupId: group }).where(eq(recipes.id, targetId));
  return group;
};

// A title word in common is not enough ("lentil stew" vs "lentil dahl"): the ingredients must overlap by half as well.
const findDishSibling = async (title: string, ingredientIds: ReadonlySet<string>): Promise<string | null> => {
  const lib = await cachedLibrary();
  const cands = lib.rs.filter((r) => !r.private && sharedDishWord(title, r.title));
  if (!cands.length || !ingredientIds.size) return null;
  const byRecipe = Map.groupBy(lib.base.filter((l) => cands.some((c) => c.id === l.recipeId)), (l) => l.recipeId);
  const scored = cands.map((c) => {
    const theirs = new Set((byRecipe.get(c.id) ?? []).map((l) => l.ingredientId));
    const shared = [...ingredientIds].filter((i) => theirs.has(i)).length;
    return { id: c.id, ratio: shared / Math.max(1, Math.min(ingredientIds.size, theirs.size)) };
  }).toSorted((a, b) => b.ratio - a.ratio);
  return scored[0] && scored[0].ratio >= 0.5 ? scored[0].id : null;
};

export const insertRecipe = (d: RecipeDraft, familyId: string, userId: string, variantOfId: string | null, credit: string | null, guard?: NewIngredientGuard) =>
  db.transaction(async (tx) => {
    const rows = await resolveIngredients(tx, d.ingredients, true, guard);
    const siblingId = variantOfId ?? (await findDishSibling(d.title, new Set(rows.flatMap((r) => (r.ingredientId ? [r.ingredientId] : [])))));
    const groupId = siblingId ? await joinVariantGroup(tx, siblingId) : null;
    const [r] = await tx.insert(recipes)
      .values({ ...recipeFields(d), slug: await freeSlug(tx, d.title), ownerFamilyId: familyId, createdBy: userId, credit, variantGroupId: groupId })
      .returning({ id: recipes.id });
    await writeBaseIngredients(tx, r.id, rows);
    return r.id;
  });

export const updateRecipe = (recipeId: string, d: RecipeDraft, guard?: NewIngredientGuard) =>
  db.transaction(async (tx) => {
    const rows = await resolveIngredients(tx, d.ingredients, true, guard);
    await tx.update(recipes).set(recipeFields(d)).where(eq(recipes.id, recipeId));
    await renameSlug(tx, recipeId, d.title);
    await writeBaseIngredients(tx, recipeId, rows);
  });

export const saveFamilyVersion = (recipeId: string, familyId: string, userId: string, desiredRows: IngredientRow[], note: string | null | undefined, guard?: NewIngredientGuard) =>
  db.transaction(async (tx) => {
    const base = await tx.select().from(recipeIngredients).where(eq(recipeIngredients.recipeId, recipeId));
    const baseLines = base.map((b) => ({ ingredientId: b.ingredientId, quantity: b.quantity === null ? null : Number(b.quantity), unit: b.unit }));
    const resolved = await resolveIngredients(tx, desiredRows, true, guard);
    const kept = resolved.map((r) => ({ ingredientId: r.ingredientId!, quantity: r.row.quantity, unit: r.row.unit, removed: false }));
    const rows = diffToOverrides(baseLines, withRemovals(baseLines, kept));

    const [existing] = await tx.select().from(recipeCustomisations).where(and(eq(recipeCustomisations.recipeId, recipeId), eq(recipeCustomisations.familyId, familyId)));
    const finalNote = note === undefined ? (existing?.note ?? null) : note;
    await tx.delete(customisationIngredients).where(and(eq(customisationIngredients.recipeId, recipeId), eq(customisationIngredients.familyId, familyId)));
    if (rows.length === 0 && !finalNote) {
      await tx.delete(recipeCustomisations).where(and(eq(recipeCustomisations.recipeId, recipeId), eq(recipeCustomisations.familyId, familyId)));
      return;
    }
    // the parent row first: customisation_ingredients references it
    await tx.insert(recipeCustomisations).values({ recipeId, familyId, note: finalNote, updatedBy: userId })
      .onConflictDoUpdate({ target: [recipeCustomisations.recipeId, recipeCustomisations.familyId], set: { note: finalNote, updatedBy: userId, updatedAt: new Date() } });
    if (rows.length) {
      await tx.insert(customisationIngredients).values(rows.map((r) => ({
        recipeId, familyId, ingredientId: r.ingredientId, removed: r.removed,
        quantity: r.quantity === null ? null : String(r.quantity), unit: r.unit,
      })));
    }
  });

// Duplicate check: the library comes from the cache; the database only answers "which titles are alike?" (trigram index).
export const findMatches = async (d: RecipeDraft): Promise<Match[]> => {
  const draftRows = await resolveIngredients(db, d.ingredients, false);
  const draftKeys = new Set(draftRows.map((r) => r.key));
  const draftNames = new Map(draftRows.map((r) => [r.key, r.row.name]));
  const [lib, hits] = await Promise.all([
    cachedLibrary(),
    db.execute(sql`select id, similarity(title, ${d.title}) as sim from recipes where archived_at is null and hidden_at is null and not private and title % ${d.title}`),
  ]);
  const sim = new Map((hits.rows as { id: string; sim: number }[]).map((r) => [r.id, Number(r.sim)]));
  const byRecipe = Map.groupBy(lib.base, (l) => l.recipeId);
  const candidates = lib.rs.filter((r) => !r.private).flatMap((r) => {
    const titleSim = sim.get(r.id) ?? 0;
    const ratio = ingredientOverlap(draftKeys, new Set((byRecipe.get(r.id) ?? []).map((l) => l.ingredientId))).ratio;
    return titleSim >= DUP_TITLE_MIN || ratio >= DUP_OVERLAP_MIN ? [{ id: r.id, title: r.title, titleSim }] : [];
  });
  const ids = new Set(candidates.map((c) => c.id));
  return matchCandidates(draftKeys, draftNames, candidates, lib.base.filter((l) => ids.has(l.recipeId)));
};

// A saved video or post link: a title, the link and an optional note. Private to the family, no ingredients.
// ponytail: the note lives in instructions[0]; give it its own column if link recipes ever need more than that.
export const insertLinkRecipe = async (d: { title: string; url: string; note: string | null }, familyId: string, userId: string): Promise<string> => {
  const [r] = await db.insert(recipes).values({
    title: d.title, servings: 4, prepMinutes: 0, type: "dinner", cuisine: "Other", instructions: d.note ? [d.note] : [],
    sourceUrl: d.url, private: true, ownerFamilyId: familyId, createdBy: userId,
  }).returning({ id: recipes.id });
  return r.id;
};

export const updateLinkRecipe = (recipeId: string, familyId: string, d: { title: string; url: string; note: string | null }) =>
  db.update(recipes).set({ title: d.title, sourceUrl: d.url, instructions: d.note ? [d.note] : [] })
    .where(and(eq(recipes.id, recipeId), eq(recipes.ownerFamilyId, familyId), eq(recipes.private, true)));
