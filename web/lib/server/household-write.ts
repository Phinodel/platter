import "server-only";
import { and, count, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { families, familyExcluded, familyRoutineItems, householdMembers, ingredients, pantryStaples } from "@/lib/db/schema";
import { DIET_TAGS, INGREDIENT_CATEGORIES, KITCHEN_EXTRAS } from "@/lib/domain/lists";
import { nameCandidates } from "@/lib/domain/ingredient-line";
import { UserError } from "@/lib/domain/action-result";

// The one place household settings are written, shared by the Family page and the AI API.

export const memberSchema = z.object({
  name: z.string().trim().min(1).max(60),
  portion: z.number().min(0.25).max(2).default(1),
  proteinTarget: z.number().int().min(0).max(400).nullable().default(null),
  proteinOther: z.number().int().min(0).max(400).default(0),
  dietTags: z.array(z.enum(DIET_TAGS)).max(DIET_TAGS.length).default([]),
});
export type MemberInput = z.infer<typeof memberSchema>;

export const kitchenSchema = z.object({
  burners: z.number().int().min(1).max(8),
  maxParallel: z.number().int().min(1).max(8),
  batchStart: z.string().regex(/^\d{1,2}:\d{2}$/),
  batchDay: z.number().int().min(0).max(6).nullable(),
  extras: z.array(z.enum(KITCHEN_EXTRAS)).max(KITCHEN_EXTRAS.length),
});
export type KitchenInput = z.infer<typeof kitchenSchema>;

export const routineSchema = z.object({ label: z.string().trim().min(1).max(80), amount: z.string().trim().max(40).nullable().default(null), category: z.enum(INGREDIENT_CATEGORIES) });
export type RoutineInput = z.infer<typeof routineSchema>;

// `selfUserId` marks the new member as the signed-in person themselves ("You" on the Family page).
export const saveMemberData = async (familyId: string, memberId: string | null, d: MemberInput, selfUserId?: string) => {
  const values = { name: d.name, dietTags: d.dietTags, portion: String(d.portion), proteinTarget: d.proteinTarget, proteinOther: d.proteinOther };
  if (memberId) {
    await db.update(householdMembers).set(values).where(and(eq(householdMembers.id, memberId), eq(householdMembers.familyId, familyId)));
    return;
  }
  const [n] = await db.select({ n: count() }).from(householdMembers).where(eq(householdMembers.familyId, familyId));
  if (Number(n.n) >= 20) throw new UserError("That is a big household. 20 members is the limit.");
  if (selfUserId) {
    const [mine] = await db.select({ id: householdMembers.id }).from(householdMembers).where(and(eq(householdMembers.familyId, familyId), eq(householdMembers.userId, selfUserId)));
    if (mine) throw new UserError("You’re already on the list.");
  }
  await db.insert(householdMembers).values({ familyId, ...values, ...(selfUserId ? { userId: selfUserId } : {}) });
};

export const removeMemberData = (familyId: string, memberId: string) =>
  db.delete(householdMembers).where(and(eq(householdMembers.id, memberId), eq(householdMembers.familyId, familyId)));

export const saveKitchenData = async (familyId: string, d: KitchenInput) => {
  const [h, m] = d.batchStart.split(":").map(Number);
  await db.update(families).set({ burners: d.burners, maxParallel: d.maxParallel, batchStartMinutes: Math.min(1439, h * 60 + m), batchDay: d.batchDay, kitchenExtras: d.extras }).where(eq(families.id, familyId));
};

export const setFishRuleData = (familyId: string, on: boolean) => db.update(families).set({ fishOnTheDay: on }).where(eq(families.id, familyId));
export const setMealTargetData = (familyId: string, target: number | null) => db.update(families).set({ weeklyMealTarget: target }).where(eq(families.id, familyId));

const findIngredient = async (name: string) => (await db.select({ id: ingredients.id }).from(ingredients).where(inArray(ingredients.name, nameCandidates(name))))[0]?.id ?? null;

export const addLeaveOutByName = async (familyId: string, name: string): Promise<boolean> => {
  const id = await findIngredient(name);
  if (!id) return false;
  const [n] = await db.select({ n: count() }).from(familyExcluded).where(eq(familyExcluded.familyId, familyId));
  if (Number(n.n) >= 60) throw new UserError("60 left-out ingredients is the limit.");
  await db.insert(familyExcluded).values({ familyId, ingredientId: id }).onConflictDoNothing();
  return true;
};

export const removeLeaveOutByName = async (familyId: string, name: string): Promise<boolean> => {
  const id = await findIngredient(name);
  if (!id) return false;
  await db.delete(familyExcluded).where(and(eq(familyExcluded.familyId, familyId), eq(familyExcluded.ingredientId, id)));
  return true;
};

export const addPantryByName = async (familyId: string, name: string): Promise<boolean> => {
  const id = await findIngredient(name);
  if (!id) return false;
  await db.insert(pantryStaples).values({ familyId, ingredientId: id }).onConflictDoNothing();
  return true;
};

export const removePantryByName = async (familyId: string, name: string): Promise<boolean> => {
  const id = await findIngredient(name);
  if (!id) return false;
  await db.delete(pantryStaples).where(and(eq(pantryStaples.familyId, familyId), eq(pantryStaples.ingredientId, id)));
  return true;
};

export const addRoutineData = async (familyId: string, d: RoutineInput) => {
  const [n] = await db.select({ n: count() }).from(familyRoutineItems).where(eq(familyRoutineItems.familyId, familyId));
  if (Number(n.n) >= 40) throw new UserError("40 weekly items is the limit.");
  await db.insert(familyRoutineItems).values({ familyId, label: d.label, amount: d.amount || null, category: d.category });
};

export const removeRoutineData = (familyId: string, id: string) =>
  db.delete(familyRoutineItems).where(and(eq(familyRoutineItems.id, id), eq(familyRoutineItems.familyId, familyId)));
