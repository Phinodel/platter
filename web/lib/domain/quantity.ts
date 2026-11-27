export const round2 = (n: number): number => Math.round(n * 100) / 100;

export const scaleQuantity = (q: number | null, portions: number, servings: number): number | null =>
  q === null || servings <= 0 ? q : round2((q * portions) / servings);
