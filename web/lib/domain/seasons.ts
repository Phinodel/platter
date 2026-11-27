export const isInSeason = (months: readonly number[] | undefined, month: number): boolean => !!months?.includes(month);

const prevMonth = (m: number) => (m === 1 ? 12 : m - 1);
const nextMonth = (m: number) => (m === 12 ? 1 : m + 1);

export const justArrived = (months: readonly number[] | undefined, month: number): boolean =>
  isInSeason(months, month) && !isInSeason(months, prevMonth(month));

export const leavingSoon = (months: readonly number[] | undefined, month: number): boolean =>
  isInSeason(months, month) && !isInSeason(months, nextMonth(month));
