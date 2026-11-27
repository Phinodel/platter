import type { Unit } from "@/lib/domain/lists";
import { splitByDiet, totalPortions, type Person, type Substitute, type SplitLine } from "@/lib/domain/diet";
import { round2, scaleQuantity } from "@/lib/domain/quantity";
import { baseUnit, niceQuantity, toBase } from "@/lib/domain/units";

export type ShopInput = { ingredientId: string; name: string; category: string; quantity: number | null; unit: Unit | null; forNames?: string[]; tag?: string };
// `unit` is the friendly display unit; `baseUnit` (g, ml, tsp or a counted unit) is what check-off state is keyed on, so a line keeps its tick when 900 g turns into 1.1 kg.
export type ShopLine = { key: string; ingredientId: string; name: string; category: string; quantity: number | null; unit: Unit | null; baseUnit: Unit | null; forNames: string[]; tag?: string };
export type Unresolved = { ingredientId: string; name: string; members: string[] };

export const aggregateShopping = (lines: ShopInput[]): ShopLine[] =>
  [...Map.groupBy(lines, (l) => `${l.ingredientId}|${baseUnit(l.unit) ?? ""}`)]
    .map(([key, group]): ShopLine => {
      const first = group[0];
      const base = baseUnit(first.unit);
      const amounts = group.flatMap((g) => (g.quantity === null ? [] : [toBase(g.quantity, g.unit)]));
      const nice = amounts.length ? niceQuantity(amounts.reduce((a, b) => a + b, 0), base) : { quantity: null, unit: base };
      return {
        key,
        ingredientId: first.ingredientId,
        name: first.name,
        category: first.category,
        unit: nice.unit,
        baseUnit: base,
        quantity: nice.quantity === null ? null : round2(nice.quantity),
        forNames: [...new Set(group.flatMap((g) => g.forNames ?? []))],
        tag: group.find((g) => g.tag)?.tag,
      };
    })
    .toSorted((a, b) => a.name.localeCompare(b.name));

export type CardLike = {
  id: string;
  title?: string;
  slug?: string | null;
  servings: number;
  ingredients: { ingredientId: string; name: string; category: string; contains: string[]; quantity: number | null; unit: Unit | null; optional?: boolean }[];
};

export type UnresolvedRecipe = { recipeId: string; title: string; slug: string | null; items: { ingredientId: string; name: string; members: string[] }[] };

// "flour (Emma, Kim), cheese (Kim)" becomes "Emma: flour" and "Kim: flour, cheese": each person once, in first-seen order.
export const groupByPerson = (items: { name: string; members: string[] }[]): { person: string; names: string[] }[] => {
  const out = new Map<string, string[]>();
  for (const i of items) for (const m of i.members) out.set(m, [...(out.get(m) ?? []), i.name]);
  return [...out].map(([person, names]) => ({ person, names }));
};

export const shoppingInputs = (
  entries: { recipeId: string; meals: number }[],
  cards: ReadonlyMap<string, CardLike>,
  eating: readonly Person[],
  extraPeople: number,
  subs: ReadonlyMap<string, ReadonlyMap<string, Substitute>>,
): { inputs: ShopInput[]; unresolved: Unresolved[]; unresolvedByRecipe: UnresolvedRecipe[] } => {
  const people = totalPortions(eating, extraPeople);
  const parts = entries.flatMap((e) => {
    const card = cards.get(e.recipeId);
    if (!card) return [];
    return card.ingredients.filter((l) => !l.optional).map((l) => {
      const scaled = scaleQuantity(l.quantity, people * e.meals, card.servings);
      const split = splitByDiet(
        { ingredientId: l.ingredientId, name: l.name, category: l.category, quantity: scaled, contains: l.contains },
        eating, extraPeople, (tag) => subs.get(l.ingredientId)?.get(tag),
      );
      return { line: l, recipe: card, ...split };
    });
  });
  const inputs = parts.flatMap((p) =>
    p.lines.map((x: SplitLine): ShopInput => ({ ingredientId: x.ingredientId, name: x.name, category: x.category, quantity: x.quantity, unit: p.line.unit, forNames: x.forNames, tag: x.tag })));
  const unresolved = [...Map.groupBy(
    parts.filter((p) => p.unresolved.length > 0).map((p) => ({ ingredientId: p.line.ingredientId, name: p.line.name, members: p.unresolved })),
    (u) => u.ingredientId,
  )].map(([, group]): Unresolved => ({
    ingredientId: group[0].ingredientId,
    name: group[0].name,
    members: [...new Set(group.flatMap((g) => g.members))],
  }));
  // The same swaps, grouped by the recipe that needs them (in plan order), so each group can link to its recipe.
  const byRecipe = new Map<string, UnresolvedRecipe>();
  for (const p of parts) {
    if (!p.unresolved.length) continue;
    const g = byRecipe.get(p.recipe.id) ?? { recipeId: p.recipe.id, title: p.recipe.title ?? "Recipe", slug: p.recipe.slug ?? null, items: [] };
    const item = g.items.find((i) => i.ingredientId === p.line.ingredientId);
    if (item) item.members = [...new Set([...item.members, ...p.unresolved])];
    else g.items.push({ ingredientId: p.line.ingredientId, name: p.line.name, members: [...p.unresolved] });
    byRecipe.set(p.recipe.id, g);
  }
  return { inputs, unresolved, unresolvedByRecipe: [...byRecipe.values()] };
};
