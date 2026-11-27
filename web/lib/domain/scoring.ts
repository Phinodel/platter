export const SCORE_WEIGHTS = { favourite: 3, thumbUp: 2, thumbDown: -2, cookedRecently: 1, cookedRecentlyCap: 3, seasonal: 2, lastWeek: -5, twoWeeksAgo: -3 } as const;

export type ScoreInput = {
  favCount: number; thumbsUp: number; thumbsDown: number; cookedLast6Months: number;
  seasonal: boolean; lastWeek: boolean; twoWeeksAgo: boolean;
};

export const recipeScore = (s: ScoreInput): number => {
  const w = SCORE_WEIGHTS;
  return s.favCount * w.favourite
    + s.thumbsUp * w.thumbUp + s.thumbsDown * w.thumbDown
    + Math.min(s.cookedLast6Months, w.cookedRecentlyCap) * w.cookedRecently
    + (s.seasonal ? w.seasonal : 0)
    + (s.lastWeek ? w.lastWeek : 0)
    + (s.twoWeeksAgo ? w.twoWeeksAgo : 0);
};
