import type { PickerCard, RecipeCard } from "@/lib/domain/cards";
import { MAIN_TYPES, type FillCand } from "@/lib/domain/fill";
import type { Person } from "@/lib/domain/diet";

export const peopleCount = (members: readonly { id: string }[], plan: { absentMemberIds: readonly string[]; extraPeople: number }): number => {
  const present = members.filter((m) => !plan.absentMemberIds.includes(m.id)).length;
  return Math.max(present, members.length === 0 ? 1 : 0) + plan.extraPeople;
};

export const shuffle = <T>(xs: readonly T[], rand: () => number = Math.random): T[] =>
  xs.map((x) => ({ x, k: rand() })).toSorted((a, b) => a.k - b.k).map((e) => e.x);

// What counts toward "shares ingredients" and "is the same dish": fresh produce and protein, not pantry staples.
const FRESH_CATEGORIES = ["vegetables", "fruit", "herbs", "meat", "fish & seafood"];

// Fish is cooked on the day, so it is never suggested as a batch dish.
export const toFillCand = (c: RecipeCard): FillCand => ({
  id: c.id, score: c.score, cuisine: c.cuisine, batch: c.batchFriendly && !c.fish, quick: c.prepMinutes <= 30, recent: c.lastWeek || c.twoWeeksAgo,
  fresh: c.ingredients.filter((l) => !l.optional && FRESH_CATEGORIES.includes(l.category)).map((l) => l.name), group: c.variantGroupId,
  main: !c.linkOnly && (MAIN_TYPES as readonly string[]).includes(c.type), dessert: !c.linkOnly && c.type === "dessert",
});

export const collapseVariants = <T extends { variantGroupId: string | null }>(list: readonly T[]): T[] => {
  const seen = new Set<string>();
  return list.filter((c) => {
    if (!c.variantGroupId) return true;
    if (seen.has(c.variantGroupId)) return false;
    seen.add(c.variantGroupId);
    return true;
  });
};

export type PickerSections<T = PickerCard> = { favourites: T[]; recommended: T[]; seasonal: T[]; others: T[] };

export const pickerSections = <T extends Pick<RecipeCard, "id" | "favourited" | "score" | "seasonal" | "variantGroupId">>(shown: readonly T[]): PickerSections<T> => {
  const favourites = shown.filter((c) => c.favourited);
  const recommended = shown
    .filter((c) => !c.favourited && c.score > 0)
    .toSorted((a, b) => b.score - a.score)
    .slice(0, 6);
  const taken = new Set([...favourites, ...recommended].map((c) => c.id));
  const seasonal = shown.filter((c) => !taken.has(c.id) && c.seasonal);
  const rest = new Set([...taken, ...seasonal.map((c) => c.id)]);
  return {
    favourites: collapseVariants(favourites),
    recommended: collapseVariants(recommended),
    seasonal: collapseVariants(seasonal),
    others: collapseVariants(shown.filter((c) => !rest.has(c.id))),
  };
};

export const weekMeals = (entries: readonly { meals: number }[]): number => entries.reduce((n, e) => n + e.meals, 0);

export const eatingPeople = <M extends { id: string; name: string; dietTags: readonly string[]; portion?: string | number }>(
  members: readonly M[],
  absentIds: readonly string[],
): Person[] =>
  members.length === 0
    ? [{ name: "Me", tags: [] }] // an empty household counts as one person, like peopleCount
    : members.filter((m) => !absentIds.includes(m.id)).map((m) => ({ name: m.name, tags: m.dietTags, portion: m.portion === undefined ? 1 : Number(m.portion) }));
