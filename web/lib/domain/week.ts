import { addDays, parseDay } from "@/lib/domain/dates";

export const dayLabel = (weekStart: string, offset: number): string =>
  parseDay(addDays(weekStart, offset)).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });
export const dayDate = (weekStart: string, offset: number): string =>
  parseDay(addDays(weekStart, offset)).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

// Which day of the plan week the big batch session falls on (0 = the first day).
export const cookOffset = (weekStartDay: number, batchDay: number | null): number => (batchDay === null ? 0 : (batchDay - weekStartDay + 7) % 7);

export type WeekEntry = { id: string; recipeId: string; title: string; kind: "batch" | "fresh"; meals: number; days: number[] };
export type WeekCard = { id: string; fridgeDays: number | null; freezerFriendly: boolean; protein: number | null; fish: boolean };
export type WeekMember = { name: string; portion: number; proteinTarget: number | null; proteinOther: number };
export type Evening = {
  offset: number; label: string; date: string;
  dishes: { entryId: string; title: string; kind: "batch" | "fresh"; warning: string | null }[];
  protein: { name: string; dinner: number; other: number; target: number; guessed: boolean }[];
};

const SAFE_DAYS = 3; // the usual safe fridge time when a recipe does not say

// One column per evening: what is eaten, whether a batch dish is still safe by then, and protein against each person's target.
export const buildEvenings = (p: { weekStart: string; entries: WeekEntry[]; cards: ReadonlyMap<string, WeekCard>; cookDay: number; members: WeekMember[] }): Evening[] =>
  Array.from({ length: 7 }, (_, offset) => {
    const todays = p.entries.filter((e) => e.days.includes(offset));
    const dishes = todays.map((e) => {
      const card = p.cards.get(e.recipeId);
      const age = offset - p.cookDay;
      let warning: string | null = null;
      if (e.kind === "batch") {
        if (age < 0) warning = "Eaten before the batch day";
        else if (age > (card?.fridgeDays ?? SAFE_DAYS)) warning = card?.freezerFriendly ? "Freeze it after cooking, thaw the day before" : "Will not keep this long";
      }
      return { entryId: e.id, title: e.title, kind: e.kind, warning };
    });
    const protein = p.members.filter((m) => m.proteinTarget !== null).map((m) => ({
      name: m.name, target: m.proteinTarget as number, other: m.proteinOther,
      dinner: Math.round(todays.reduce((n, e) => n + (p.cards.get(e.recipeId)?.protein ?? 0) * m.portion, 0)),
      guessed: todays.some((e) => p.cards.get(e.recipeId)?.protein == null),
    }));
    return { offset, label: dayLabel(p.weekStart, offset), date: dayDate(p.weekStart, offset), dishes, protein };
  });

export const unassignedMeals = (entries: readonly { meals: number; days: readonly number[] }[]): number =>
  entries.reduce((n, e) => n + Math.max(0, e.meals - e.days.length), 0);

// Fish is cooked and eaten on the day; 1 to 2 meals a week is the aim.
export const fishNote = (entries: readonly { recipeId: string; meals: number }[], cards: ReadonlyMap<string, { fish: boolean }>): { meals: number; note: string } => {
  const meals = entries.reduce((n, e) => n + (cards.get(e.recipeId)?.fish ? e.meals : 0), 0);
  return { meals, note: meals === 0 ? "No fish yet. 1 to 2 meals a week is the aim." : meals > 2 ? `${meals} fish meals: more than the usual 1 to 2.` : `${meals} fish ${meals === 1 ? "meal" : "meals"}. On target.` };
};
