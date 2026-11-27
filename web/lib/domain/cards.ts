import { isInSeason, justArrived, leavingSoon } from "@/lib/domain/seasons";
import { applyOverrides, type Override } from "@/lib/domain/customisation";
import { linkLabel } from "@/lib/domain/links";
import { estimateProtein } from "@/lib/domain/protein";
import { isFreshFish } from "@/lib/domain/allergens";
import { recipeScore } from "@/lib/domain/scoring";
import type { Unit } from "@/lib/domain/lists";

// Herbs are not tracked for season: they are cheap, potted and always around.
export const tracksSeason = (l: { isProduce: boolean; category: string }): boolean => l.isProduce && l.category !== "herbs";

export type IngredientLine = {
  ingredientId: string;
  name: string;
  isProduce: boolean;
  category: string;
  contains: string[];
  quantity: number | null;
  unit: Unit | null;
  note: string | null;
  optional: boolean;
  proteinPer100g: number | null;
  pieceGrams: number | null;
  status: "same" | "changed" | "added";
  baseQuantity: number | null;
  baseUnit: Unit | null;
};

export type RecipeCard = {
  id: string;
  slug: string | null; // the readable address; null for saved links
  title: string;
  type: string;
  cuisine: string;
  prepMinutes: number;
  servings: number;
  freezerFriendly: boolean;
  batchFriendly: boolean;
  fridgeDays: number | null;
  variantGroupId: string | null;
  variantCount: number;
  mine: boolean;
  private: boolean;
  linkOnly: boolean; // a saved video or post link: no ingredients, never public
  leftOut: string[]; // ingredients this family leaves out (garlic, onion...)
  protein: number | null; // estimated grams per adult portion
  fish: boolean; // contains fish or shellfish: cooked on the day, never batch-cooked
  cookWith: string[];
  handsOn: number | null;
  linkHost: string | null;
  note: string | null;
  ingredients: IngredientLine[];
  outOfSeason: string[];
  seasonal: boolean;
  favourited: boolean;
  favCount: number;
  thumbsUp: number;
  thumbsDown: number;
  lastWeek: boolean;
  twoWeeksAgo: boolean;
  score: number;
};

// The recipe picker only shows ingredient names (a preview and a count), while a full card carries quantities, units and
// allergen flags for every line. Sending names only keeps the plan page around a tenth of its former size.
export type PickerCard = Omit<RecipeCard, "ingredients"> & { ingredients: { name: string }[] };
export const toPickerCard = (c: RecipeCard): PickerCard => ({ ...c, ingredients: c.ingredients.map(({ name }) => ({ name })) });

export type RecipeRow = {
  id: string; slug?: string | null; title: string; type: string; cuisine: string; prepMinutes: number; servings: number;
  freezerFriendly: boolean; batchFriendly: boolean; fridgeDays: number | null; variantGroupId: string | null;
  createdBy: string;
  ownerFamilyId: string | null;
  private: boolean;
  sourceUrl: string | null;
  note: string | null;
  cookWith: string[];
  handsOnMinutes: number | null;
};

export type BaseRow = {
  recipeId: string; ingredientId: string; name: string; isProduce: boolean; category: string; contains: string[];
  quantity: number | null; unit: Unit | null; note: string | null;
  optional: boolean; proteinPer100g: number | null; pieceGrams: number | null;
};

export type OverrideRow = Override & { recipeId: string };

export type CardInputs = {
  viewerId: string;
  month: number;
  lastWeek: string;
  twoWeeksAgo: string;
  recipes: RecipeRow[];
  base: BaseRow[];
  overrides: OverrideRow[];
  seasons: { ingredientId: string; months: number[] }[];
  favourites: { recipeId: string; userId: string }[];
  ratings: { recipeId: string; value: number }[];
  cooked: { recipeId: string; weekStart: string }[];
  excluded?: ReadonlySet<string>; // ingredient ids this family leaves out
  fishRule?: boolean; // fish dishes are cooked on the day (default on)
};

const countBy = <T>(xs: T[], key: (x: T) => string): Map<string, number> =>
  new Map([...Map.groupBy(xs, key)].map(([k, v]) => [k, v.length]));

export const buildRecipeCards = (i: CardInputs): RecipeCard[] => {
  const seasonById = new Map(i.seasons.map((s) => [s.ingredientId, s.months]));
  const favsByRecipe = Map.groupBy(i.favourites, (f) => f.recipeId);
  const thumbs = Map.groupBy(i.ratings, (r) => r.recipeId);
  const cookedByRecipe = Map.groupBy(i.cooked, (c) => c.recipeId);
  const baseByRecipe = Map.groupBy(i.base, (b) => b.recipeId);
  const overridesByRecipe = Map.groupBy(i.overrides, (o) => o.recipeId);
  const groupSize = countBy(i.recipes.filter((r) => r.variantGroupId), (r) => r.variantGroupId!);

  return i.recipes.map((r): RecipeCard => {
    const base = baseByRecipe.get(r.id) ?? [];
    const baseInfo = new Map(base.map((b) => [b.ingredientId, b]));
    const effective = applyOverrides(
      base.map((b) => ({ ingredientId: b.ingredientId, quantity: b.quantity, unit: b.unit })),
      overridesByRecipe.get(r.id) ?? [],
    );
    const all = effective.map((l): IngredientLine => {
      const meta = baseInfo.get(l.ingredientId);
      return {
        ingredientId: l.ingredientId,
        name: meta?.name ?? "",
        isProduce: meta?.isProduce ?? false,
        category: meta?.category ?? "other",
        contains: meta?.contains ?? [],
        quantity: l.quantity,
        unit: l.unit,
        note: meta?.note ?? null,
        optional: meta?.optional ?? false,
        proteinPer100g: meta?.proteinPer100g ?? null,
        pieceGrams: meta?.pieceGrams ?? null,
        status: l.status,
        baseQuantity: meta?.quantity ?? null,
        baseUnit: meta?.unit ?? null,
      };
    });
    const ingredients = all.filter((l) => !i.excluded?.has(l.ingredientId));
    const leftOut = all.filter((l) => i.excluded?.has(l.ingredientId)).map((l) => l.name);
    const produce = ingredients.filter(tracksSeason);
    const outOfSeason = produce.filter((l) => !isInSeason(seasonById.get(l.ingredientId), i.month)).map((l) => l.name);
    const seasonal = produce.length > 0 && outOfSeason.length === 0;
    const favs = new Set((favsByRecipe.get(r.id) ?? []).map((f) => f.userId));
    const cooked = (cookedByRecipe.get(r.id) ?? []).map((c) => c.weekStart);
    const lastWeek = cooked.includes(i.lastWeek);
    const twoWeeksAgo = cooked.includes(i.twoWeeksAgo);
    const up = (thumbs.get(r.id) ?? []).filter((t) => t.value > 0).length;
    const down = (thumbs.get(r.id) ?? []).length - up;
    const group = r.variantGroupId ? (groupSize.get(r.variantGroupId) ?? 1) - 1 : 0;

    return {
      id: r.id, slug: r.slug ?? null, title: r.title, type: r.type, cuisine: r.cuisine, prepMinutes: r.prepMinutes, servings: r.servings,
      freezerFriendly: r.freezerFriendly, batchFriendly: r.batchFriendly, fridgeDays: r.fridgeDays,
      variantGroupId: r.variantGroupId, variantCount: group, mine: r.createdBy === i.viewerId,
      private: r.private, linkOnly: r.private && ingredients.length === 0 && !!r.sourceUrl, linkHost: r.private && r.sourceUrl ? linkLabel(r.sourceUrl) : null, note: r.private ? r.note : null,
      ingredients, outOfSeason, seasonal, leftOut,
      protein: estimateProtein(ingredients.map((l) => ({ quantity: l.quantity, unit: l.unit, proteinPer100g: l.proteinPer100g, pieceGrams: l.pieceGrams, category: l.category, optional: l.optional })), r.servings),
      fish: (i.fishRule ?? true) && ingredients.some(isFreshFish),
      cookWith: r.cookWith, handsOn: r.handsOnMinutes,
      favourited: favs.has(i.viewerId), favCount: favs.size,
      thumbsUp: up, thumbsDown: down, lastWeek, twoWeeksAgo,
      score: recipeScore({ favCount: favs.size, thumbsUp: up, thumbsDown: down, cookedLast6Months: cooked.length, seasonal, lastWeek, twoWeeksAgo }),
    };
  });
};

export { justArrived, leavingSoon, isInSeason };
