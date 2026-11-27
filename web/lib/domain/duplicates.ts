export const DUP_TITLE_MIN = 0.5;
export const DUP_OVERLAP_MIN = 0.8;

export const ingredientOverlap = (a: ReadonlySet<string>, b: ReadonlySet<string>): { shared: number; ratio: number } => {
  const shared = [...a].filter((x) => b.has(x)).length;
  const max = Math.max(a.size, b.size);
  return { shared, ratio: max === 0 ? 0 : shared / max };
};

export type Candidate = { id: string; title: string; titleSim: number };
export type BaseLine = { recipeId: string; ingredientId: string; name: string };
export type Match = {
  id: string; title: string; titleSim: number; shared: number; ratio: number; total: number;
  onlyInDraft: string[]; onlyInBase: string[];
};

export const matchCandidates = (
  draftKeys: ReadonlySet<string>,
  draftNames: ReadonlyMap<string, string>,
  candidates: Candidate[],
  lines: BaseLine[],
): Match[] => {
  const byRecipe = Map.groupBy(lines, (l) => l.recipeId);
  return candidates
    .flatMap((c): Match[] => {
      const mine = byRecipe.get(c.id) ?? [];
      const theirKeys = new Set(mine.map((l) => l.ingredientId));
      const { shared, ratio } = ingredientOverlap(draftKeys, theirKeys);
      if (c.titleSim < DUP_TITLE_MIN && ratio < DUP_OVERLAP_MIN) return [];
      return [{
        id: c.id, title: c.title, titleSim: c.titleSim, shared, ratio,
        total: Math.max(draftKeys.size, theirKeys.size),
        onlyInDraft: [...draftKeys].filter((k) => !theirKeys.has(k)).map((k) => draftNames.get(k) ?? k),
        onlyInBase: mine.filter((l) => !draftKeys.has(l.ingredientId)).map((l) => l.name),
      }];
    })
    .toSorted((a, b) => b.ratio - a.ratio || b.titleSim - a.titleSim)
    .slice(0, 5);
};

export const identicalMatchId = (matches: Match[]): string | null =>
  matches.find((m) => m.ratio === 1 && m.onlyInDraft.length === 0 && m.onlyInBase.length === 0)?.id ?? null;

// ponytail: generic words kept in a fixed list; grow it when false links show up
const GENERIC_TITLE_WORDS = new Set([
  "easy", "best", "ever", "ultimate", "simple", "quick", "classic", "family", "slow", "cooker", "one", "pan", "pot",
  "with", "and", "the", "for", "style", "homemade", "healthy", "lighter", "spicy", "creamy", "chunky", "vegan", "vegetarian",
  "minute", "minutes", "makeover", "feed", "crowd", "loaf", "triple", "next", "level", "air", "fryer", "bowl", "wrap", "flatbread",
  "chicken", "beef", "lamb", "pork", "prawn", "prawns", "fish", "salmon", "sausage", "chorizo", "mushroom", "spinach", "pea",
  "lemon", "orange", "chocolate", "apple", "raspberry", "blackberry", "pumpkin", "tomato", "vegetable", "bean", "onion",
]);

const dishStem = (w: string) => w.replace(/[se]+$/, "");

export const dishWords = (title: string): Set<string> =>
  new Set(
    title.toLowerCase().split(/[^a-z]+/)
      .filter((w) => w.length >= 4 && !GENERIC_TITLE_WORDS.has(w))
      .map(dishStem)
      .filter((w) => w.length >= 4),
  );

export const sharedDishWord = (a: string, b: string): string | null => {
  const bw = dishWords(b);
  return [...dishWords(a)].find((w) => bw.has(w)) ?? null;
};
