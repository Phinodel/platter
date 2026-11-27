"use server";
import { revalidatePath } from "next/cache";
import { and, eq, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { families, householdMembers, mealPlans, planEntries, profiles, recipes, shoppingItems } from "@/lib/db/schema";
import { requireUser, requireViewer, requireWriter } from "@/lib/server/session";
import { getFamily } from "@/lib/server/queries";
import { todayParis, weekStartFor } from "@/lib/domain/dates";

import { addComment, assertRoom, ensurePlan, addSuggestions, markPlanChanged, planMeals, sharePlan, toggleApproval, setRating as setRatingOp, recipeHasFish } from "@/lib/server/plan-ops";
import { ownedEntry, ownedItem } from "@/lib/server/ownership";
import { allow, TOO_MANY } from "@/lib/server/rate-limit";
import { INGREDIENT_CATEGORIES, MEAL_KINDS, UNITS, type Unit } from "@/lib/domain/lists";
import { guarded, UserError } from "@/lib/domain/action-result";
import { PLAN_FULL, PLAN_MAX_MEALS, SHOPPING_FULL, SHOPPING_MAX_ITEMS } from "@/lib/domain/limits";
import { count } from "drizzle-orm";

const getOrCreatePlan = async (week: string) => {
  const viewer = await requireWriter();
  return ensurePlan(viewer.familyId, viewer.userId, week);
};

function revalidatePlan(week: string) {
  revalidatePath(`/plan/${week}`);
  revalidatePath(`/plan/${week}/shopping`);
  revalidatePath("/");
}

async function notifyChanged(planId: string, viewer: { userId: string; name: string }) {
  const [p] = await db.select().from(mealPlans).where(eq(mealPlans.id, planId));
  if (p) await markPlanChanged(p, viewer.userId, viewer.name);
}

async function addEntryImpl(week: string, recipeId: string, kind: string) {
  const viewer = await requireViewer();
  const k = z.enum(MEAL_KINDS).parse(kind);
  z.string().uuid().parse(recipeId);
  const plan = await getOrCreatePlan(week);
  await assertRoom(plan.id, 1);
  const fishRule = (await getFamily(viewer.familyId)).fishOnTheDay;
  const kindFinal = k === "batch" && fishRule && (await recipeHasFish(recipeId)) ? "fresh" : k; // fish is cooked on the day
  const [r] = await db.select({ id: recipes.id }).from(recipes).where(and(eq(recipes.id, recipeId), isNull(recipes.archivedAt), isNull(recipes.hiddenAt), or(eq(recipes.private, false), eq(recipes.ownerFamilyId, viewer.familyId))));
  if (!r) throw new UserError("That recipe isn’t available any more.");
  await db.insert(planEntries).values({ planId: plan.id, recipeId, kind: kindFinal, meals: 1 });
  await notifyChanged(plan.id, viewer);
  revalidatePlan(plan.weekStart);
}

async function removeEntryImpl(entryId: string) {
  const viewer = await requireViewer();
  const row = await ownedEntry(entryId, viewer.familyId);
  await db.delete(planEntries).where(eq(planEntries.id, entryId));
  await notifyChanged(row.entry.planId, viewer);
  revalidatePlan(row.planWeek);
}

async function moveEntryImpl(entryId: string, kind: string) {
  const viewer = await requireViewer();
  const k = z.enum(MEAL_KINDS).parse(kind);
  const row = await ownedEntry(entryId, viewer.familyId);
  if (k === "batch" && (await getFamily(viewer.familyId)).fishOnTheDay && (await recipeHasFish(row.entry.recipeId))) return; // fish stays a fresh meal
  await db.update(planEntries).set({ kind: k, createdAt: new Date() }).where(eq(planEntries.id, entryId));
  await notifyChanged(row.entry.planId, viewer);
  revalidatePlan(row.planWeek);
}

async function setMealsImpl(entryId: string, formData: FormData) {
  const viewer = await requireViewer();
  const row = await ownedEntry(entryId, viewer.familyId);
  const meals = z.coerce.number().int().min(1).max(20).parse(formData.get("meals"));
  if (meals > row.entry.meals && (await planMeals(row.entry.planId)) - row.entry.meals + meals > PLAN_MAX_MEALS) throw new UserError(PLAN_FULL);
  await db.update(planEntries).set({ meals }).where(eq(planEntries.id, entryId));
  await notifyChanged(row.entry.planId, viewer);
  revalidatePlan(row.planWeek);
}

async function saveOptionsImpl(week: string, formData: FormData) {
  const viewer = await requireViewer();
  const plan = await getOrCreatePlan(week);
  const members = await db.select({ id: householdMembers.id }).from(householdMembers).where(eq(householdMembers.familyId, viewer.familyId));
  const memberIds = new Set(members.map((m) => m.id));
  const absent = formData.getAll("absent").map(String).filter((id) => memberIds.has(id));
  const extraPeople = z.coerce.number().int().min(0).max(10).parse(formData.get("extraPeople") ?? 0);
  await db.update(mealPlans).set({ absentMemberIds: absent, extraPeople }).where(eq(mealPlans.id, plan.id));
  await markPlanChanged(plan, viewer.userId, viewer.name);
  revalidatePlan(plan.weekStart);
}

async function setWeeklyTargetImpl(formData: FormData) {
  const viewer = await requireUser();
  const raw = String(formData.get("target") ?? "").trim();
  const target = raw === "" ? null : z.coerce.number().int().min(1).max(100).parse(raw);
  await db.update(families).set({ weeklyMealTarget: target }).where(eq(families.id, viewer.familyId));
  revalidatePath("/", "layout");
}

async function toggleLineImpl(week: string, ingredientId: string, unit: string | null) {
  await requireUser();
  z.string().uuid().parse(ingredientId);
  const plan = await getOrCreatePlan(week);
  const u: Unit | null = unit === null ? null : z.enum(UNITS).parse(unit);
  const unitCond = u === null ? isNull(shoppingItems.unit) : eq(shoppingItems.unit, u);
  const [row] = await db.select().from(shoppingItems).where(and(eq(shoppingItems.planId, plan.id), eq(shoppingItems.ingredientId, ingredientId), unitCond, eq(shoppingItems.isManual, false)));
  if (row) await db.update(shoppingItems).set({ checked: !row.checked }).where(eq(shoppingItems.id, row.id));
  else {
    try {
      await db.insert(shoppingItems).values({ planId: plan.id, ingredientId, unit: u, checked: true });
    } catch (e) {
      if ((e as { code?: string }).code !== "23505") throw e; // a double tap already created the row
    }
  }
  revalidatePath(`/plan/${plan.weekStart}/shopping`);
}

async function toggleManualImpl(itemId: string) {
  const viewer = await requireUser();
  const row = await ownedItem(itemId, viewer.familyId);
  await db.update(shoppingItems).set({ checked: !row.item.checked }).where(eq(shoppingItems.id, itemId));
  revalidatePath(`/plan/${row.week}/shopping`);
}

async function addManualItemImpl(week: string, formData: FormData) {
  await requireUser();
  const plan = await getOrCreatePlan(week);
  const label = z.string().trim().min(1).max(120).parse(formData.get("label"));
  const category = z.enum(INGREDIENT_CATEGORIES).parse(formData.get("category"));
  const [n] = await db.select({ n: count() }).from(shoppingItems).where(eq(shoppingItems.planId, plan.id));
  if (Number(n.n) >= SHOPPING_MAX_ITEMS) throw new UserError(SHOPPING_FULL);
  await db.insert(shoppingItems).values({ planId: plan.id, label, category, isManual: true });
  revalidatePath(`/plan/${plan.weekStart}/shopping`);
}

async function removeManualItemImpl(itemId: string) {
  const viewer = await requireUser();
  const row = await ownedItem(itemId, viewer.familyId);
  await db.delete(shoppingItems).where(and(eq(shoppingItems.id, itemId), eq(shoppingItems.isManual, true)));
  revalidatePath(`/plan/${row.week}/shopping`);
}


async function planForWeek(week: string) {
  const viewer = await requireWriter();
  const plan = await getOrCreatePlan(week);
  return { viewer, plan };
}

async function sharePlanActionImpl(week: string) {
  await requireUser();
  const { viewer, plan } = await planForWeek(week);
  const profileCount = (await db.select({ id: profiles.id }).from(profiles).where(eq(profiles.familyId, viewer.familyId))).length;
  if (profileCount < 2) throw new UserError("Invite someone to the family first, then share away.");
  await sharePlan(plan, viewer.userId, viewer.name);
  revalidatePlan(plan.weekStart);
}

async function approveActionImpl(week: string) {
  await requireUser();
  const { plan, viewer } = await planForWeek(week);
  await toggleApproval(plan, viewer.userId);
  revalidatePlan(plan.weekStart);
}

async function commentActionImpl(week: string, formData: FormData) {
  await requireUser();
  const { plan, viewer } = await planForWeek(week);
  const body = z.string().trim().min(1).max(1000).parse(formData.get("body"));
  if (!(await allow(`comment:${viewer.userId}`, 60, 3600))) throw new UserError(TOO_MANY);
  await addComment(plan, viewer.userId, viewer.name, body);
  revalidatePlan(plan.weekStart);
}

async function suggestActionImpl(week: string) {
  const { plan, viewer } = await planForWeek(week);
  const fam = await getFamily(viewer.familyId);
  await addSuggestions(plan, viewer, fam);
  revalidatePlan(plan.weekStart);
}

async function rateActionImpl(entryId: string, formData: FormData) {
  const viewer = await requireUser();
  const row = await ownedEntry(entryId, viewer.familyId);
  const fam = await getFamily(viewer.familyId);
  if (row.planWeek >= weekStartFor(todayParis(), fam.weekStartDay)) throw new UserError("Ratings open once the week is over.");
  const value = z.coerce.number().int().min(-1).max(1).parse(formData.get("value"));
  await setRatingOp(entryId, viewer.userId, value as -1 | 0 | 1);
  revalidatePath("/");
}

// Picks the evenings (0 = first day of the week) a dish is eaten. The number of meals follows the days chosen.
async function setEntryDaysImpl(entryId: string, days: number[]) {
  const viewer = await requireWriter();
  const clean = [...new Set(z.array(z.number().int().min(0).max(6)).max(7).parse(days))].toSorted((a, b) => a - b);
  const row = await ownedEntry(entryId, viewer.familyId);
  if (clean.length > row.entry.meals && (await planMeals(row.entry.planId)) - row.entry.meals + clean.length > PLAN_MAX_MEALS) throw new UserError(PLAN_FULL);
  await db.update(planEntries).set({ days: clean, ...(clean.length ? { meals: clean.length } : {}) }).where(eq(planEntries.id, entryId));
  await notifyChanged(row.entry.planId, viewer);
  revalidatePlan(row.planWeek);
}
export const addEntry = guarded(addEntryImpl);
export const removeEntry = guarded(removeEntryImpl);
export const moveEntry = guarded(moveEntryImpl);
export const setMeals = guarded(setMealsImpl);
export const saveOptions = guarded(saveOptionsImpl);
export const setWeeklyTarget = guarded(setWeeklyTargetImpl);
export const toggleLine = guarded(toggleLineImpl);
export const toggleManual = guarded(toggleManualImpl);
export const addManualItem = guarded(addManualItemImpl);
export const removeManualItem = guarded(removeManualItemImpl);
export const setEntryDays = guarded(setEntryDaysImpl);
export const sharePlanAction = guarded(sharePlanActionImpl);
export const approveAction = guarded(approveActionImpl);
export const commentAction = guarded(commentActionImpl);
export const suggestAction = guarded(suggestActionImpl);
export const rateAction = guarded(rateActionImpl);
