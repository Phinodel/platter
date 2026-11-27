export const uniqueBy = <T>(xs: readonly T[], key: (x: T) => string): T[] =>
  [...Map.groupBy(xs, key).values()].map((g) => g[0]);
