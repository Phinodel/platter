// Extra ways to order the recipe list. No sort means the default order (best fit first).
export const SORTS = ["new", "popular"] as const;
export type Sort = (typeof SORTS)[number];
export type RecipeStat = { createdAt: number; favs: number };

// Popular = most accounts that favourited it; ties go to the newer recipe so the order is stable.
export const sortRecipes = <T extends { id: string }>(list: T[], sort: Sort, stats: Map<string, RecipeStat>): T[] => {
  const at = (r: T) => stats.get(r.id)?.createdAt ?? 0;
  const favs = (r: T) => stats.get(r.id)?.favs ?? 0;
  return [...list].sort((a, b) => (sort === "popular" ? favs(b) - favs(a) : 0) || at(b) - at(a));
};
