// `fresh` is the fresh produce and protein in the dish (vegetables, fruit, herbs, meat, fish), `group` its variant group if it has one.
export type FillCand = {
  id: string; score: number; cuisine: string; batch: boolean; quick: boolean; recent: boolean; main: boolean; dessert: boolean;
  fresh?: readonly string[]; group?: string | null;
};
export type Pick = { recipeId: string; kind: "batch" | "fresh"; meals: number };

export const BATCH_MEALS = 3;
export const DEFAULT_GOAL = 8;
export const MAIN_TYPES = ["dinner", "lunch", "soup", "salad"] as const;

// 2 batch dishes (3 meals each) per 8 meals, the rest quick fresh meals; at least one batch dish from 3 meals up.
export const batchDishCount = (need: number): number => (need < BATCH_MEALS ? 0 : Math.min(3, Math.max(1, Math.floor(need / 4))));

type State = { taken: ReadonlySet<string>; cuisines: ReadonlySet<string>; picked: readonly FillCand[]; out: Pick[] };

const OVERLAP_CAP = 3; // shared ingredients beyond this add nothing: the point is less waste, not one giant pot of cabbage
const SIMILAR_AT = 0.5; // two dishes sharing half their fresh ingredients count as the same dish
const MIN_FRESH = 3; // a dish with fewer fresh ingredients is too short to judge

const shared = (a: readonly string[] = [], b: readonly string[] = []): number => {
  const set = new Set(b);
  return a.filter((x) => set.has(x)).length;
};

// Reward dishes that use up what the week already buys.
export const overlapBonus = (c: FillCand, picked: readonly FillCand[]): number =>
  Math.min(OVERLAP_CAP, new Set(picked.flatMap((p) => (p.fresh ?? []).filter((x) => shared([x], c.fresh) > 0))).size);

// Two versions of one dish, or two dishes built from nearly the same ingredients.
export const similar = (a: FillCand, b: FillCand): boolean => {
  if (a.group && a.group === b.group) return true;
  const fa = a.fresh ?? [];
  const fb = b.fresh ?? [];
  if (fa.length < MIN_FRESH || fb.length < MIN_FRESH) return false;
  return shared(fa, fb) / (new Set([...fa, ...fb]).size) >= SIMILAR_AT;
};

const ranked = (cands: readonly FillCand[], taken: ReadonlySet<string>, picked: readonly FillCand[]) => {
  const fit = (c: FillCand) => c.score + overlapBonus(c, picked);
  const open = cands.filter((c) => !taken.has(c.id));
  const varied = open.filter((c) => !picked.some((p) => similar(c, p)));
  // Fall back to similar dishes only when nothing else is left, so the week still fills up.
  return (varied.length ? varied : open).toSorted((a, b) => Number(a.recent) - Number(b.recent) || fit(b) - fit(a));
};

const choose = (list: readonly FillCand[], cuisines: ReadonlySet<string>) => list.find((c) => !cuisines.has(c.cuisine)) ?? list[0];

// Mains only (a dessert is never a main meal). Batch dishes first, then fresh meals.
export const fillPlan = (cands: readonly FillCand[], need: number, taken0: ReadonlySet<string>): Pick[] => {
  const mains = cands.filter((c) => c.main);
  const batches = batchDishCount(need);
  const slots: ("batch" | "fresh")[] = [
    ...Array.from({ length: batches }, () => "batch" as const),
    ...Array.from({ length: Math.max(0, need - batches * BATCH_MEALS) }, () => "fresh" as const),
  ];
  const end = slots.reduce<State>((s, kind) => {
    const avail = ranked(mains, s.taken, s.picked);
    const fit = avail.filter((c) => (kind === "batch" ? c.batch : c.quick));
    const pick = choose(fit.length ? fit : avail, s.cuisines);
    if (!pick) return s;
    return {
      taken: new Set([...s.taken, pick.id]),
      cuisines: new Set([...s.cuisines, pick.cuisine]),
      picked: [...s.picked, pick],
      out: [...s.out, { recipeId: pick.id, kind, meals: kind === "batch" ? BATCH_MEALS : 1 }],
    };
  }, { taken: taken0, cuisines: new Set(), picked: cands.filter((c) => taken0.has(c.id)), out: [] });
  return end.out;
};

// One dessert on top of the mains, only when the plan has none yet.
export const pickDessert = (cands: readonly FillCand[], taken: ReadonlySet<string>): Pick | null => {
  const d = ranked(cands.filter((c) => c.dessert), taken, cands.filter((c) => taken.has(c.id)))[0];
  return d ? { recipeId: d.id, kind: d.batch ? "batch" : "fresh", meals: 1 } : null;
};
