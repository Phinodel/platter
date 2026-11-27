import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { familyExcluded, familyRoutineItems, ingredients } from "@/lib/db/schema";
import { getFamily, getMembers, getPantry } from "@/lib/server/queries";
import { clock } from "@/lib/domain/session";
import type { HouseholdData } from "@/lib/domain/profile";

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const getExcluded = (familyId: string) =>
  db.select({ id: ingredients.id, name: ingredients.name }).from(familyExcluded)
    .innerJoin(ingredients, eq(ingredients.id, familyExcluded.ingredientId)).where(eq(familyExcluded.familyId, familyId)).orderBy(asc(ingredients.name));

export const getRoutine = (familyId: string) =>
  db.select().from(familyRoutineItems).where(eq(familyRoutineItems.familyId, familyId)).orderBy(asc(familyRoutineItems.createdAt));

// Everything the app knows about how this household eats and cooks, in one shape (family page, AI profile, API).
export const loadHousehold = async (familyId: string): Promise<HouseholdData> => {
  const [fam, members, left, routine, pantry] = await Promise.all([getFamily(familyId), getMembers(familyId), getExcluded(familyId), getRoutine(familyId), getPantry(familyId)]);
  return {
    familyName: fam.name,
    weekStartDay: WEEKDAYS[fam.weekStartDay],
    mealTarget: fam.weeklyMealTarget,
    batchDay: WEEKDAYS[fam.batchDay ?? fam.weekStartDay],
    batchStart: clock(fam.batchStartMinutes),
    fishOnTheDay: fam.fishOnTheDay,
    burners: fam.burners,
    maxParallel: fam.maxParallel,
    extras: fam.kitchenExtras,
    members: members.map((m) => ({ id: m.id, name: m.name, portion: Number(m.portion), dietTags: m.dietTags, proteinTarget: m.proteinTarget, proteinOther: m.proteinOther })),
    leaveOut: left.map((l) => l.name),
    pantry: pantry.map((p) => p.name),
    routine: routine.map((r) => ({ id: r.id, label: r.label, amount: r.amount, category: r.category })),
  };
};
