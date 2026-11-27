import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { UserError } from "@/lib/domain/action-result";
import { mealPlans, planEntries, shoppingItems } from "@/lib/db/schema";

// "Not found" for anything that is missing or belongs to another family (never reveals which).
export async function ownedEntry(entryId: string, familyId: string) {
  z.string().uuid().parse(entryId);
  const [row] = await db.select({ entry: planEntries, planWeek: mealPlans.weekStart, planFamily: mealPlans.familyId })
    .from(planEntries).innerJoin(mealPlans, eq(mealPlans.id, planEntries.planId)).where(eq(planEntries.id, entryId));
  if (!row || row.planFamily !== familyId) throw new UserError("Not found");
  return row;
}

export async function ownedItem(itemId: string, familyId: string) {
  z.string().uuid().parse(itemId);
  const [row] = await db.select({ item: shoppingItems, week: mealPlans.weekStart, fam: mealPlans.familyId })
    .from(shoppingItems).innerJoin(mealPlans, eq(mealPlans.id, shoppingItems.planId)).where(eq(shoppingItems.id, itemId));
  if (!row || row.fam !== familyId) throw new UserError("Not found");
  return row;
}
