const DAY_MS = 86_400_000;

export const parseDay = (day: string): Date => new Date(`${day}T00:00:00Z`);

export const toDay = (d: Date): string => d.toISOString().slice(0, 10);

export const addDays = (day: string, n: number): string => toDay(new Date(parseDay(day).getTime() + n * DAY_MS));

export const weekStartFor = (day: string, startDay: number): string =>
  addDays(day, -((parseDay(day).getUTCDay() - startDay + 7) % 7));

export const todayParis = (): string => new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });

export const monthOf = (day: string): number => parseDay(day).getUTCMonth() + 1;

// Rejects impossible dates such as 2026-02-30, which `new Date` would quietly roll over to March.
// Also bounded to 2000-2100: year 0000 is not a Postgres date and nobody plans meals for year 9999.
export const isIsoDay = (s: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) && s >= "2000-01-01" && s <= "2100-12-31" && !Number.isNaN(parseDay(s).getTime()) && toDay(parseDay(s)) === s;

export const weekLabel = (weekStart: string): string => {
  const fmt = (d: string) => parseDay(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  return `${fmt(weekStart)} – ${fmt(addDays(weekStart, 6))}`;
};
