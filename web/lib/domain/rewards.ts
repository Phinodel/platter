// Contribution rewards: share real recipes (by hand or through an AI assistant) to earn perks and stars.
export const MIN_INGREDIENTS = 3;
export const MIN_STEPS = 2;

export const isQualifying = (r: { ingredientCount: number; stepCount: number }): boolean =>
  r.ingredientCount >= MIN_INGREDIENTS && r.stepCount >= MIN_STEPS;

export const CUSTOMISE_NEED = 1;
export const STAR_STEPS = [5, 10, 15, 25] as const; // recipes needed for 1, 2, 3, 4 stars
export const VARIANTS_NEED = 25; // the 4th star also lets you see (anonymous) versions of your recipes

export const starsFor = (count: number): number => STAR_STEPS.filter((s) => count >= s).length;

export const nextStar = (count: number) => {
  const need = STAR_STEPS.find((s) => s > count);
  return need ? { stars: starsFor(count) + 1, need, remaining: need - count } : null;
};

export const PERKS = [
  { need: CUSTOMISE_NEED, label: "Make any recipe your own with “Our version”" },
  { need: STAR_STEPS[0], label: "1 star next to your name" },
  { need: STAR_STEPS[1], label: "2 stars" },
  { need: STAR_STEPS[2], label: "3 stars" },
  { need: STAR_STEPS[3], label: "4 stars, and a peek at how other cooks twisted your recipes (anonymously)" },
] as const;

export const initialsOf = (name: string): string =>
  name.trim().split(/\s+/).filter(Boolean).map((w) => Array.from(w)[0]).join("").slice(0, 2).toUpperCase() || "?";

// What shows under a recipe as its source: initials by default, the full name only if the person chose to.
export const creditFor = (name: string, shareFullName: boolean): string => (shareFullName ? name.trim().slice(0, 80) : initialsOf(name));
