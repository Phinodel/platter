"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { expireLibraryFromAction } from "@/lib/server/library-cache";
import { requireUser } from "@/lib/server/session";
import { setSubstitute, togglePantry, markAllRead } from "@/lib/server/plan-ops";
import { newIngredientGuard } from "@/lib/server/recipe-write";
import { allow, TOO_MANY } from "@/lib/server/rate-limit";
import { guarded, UserError } from "@/lib/domain/action-result";
import { db } from "@/lib/db";
import { ingredients } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

export async function togglePantryAction(ingredientId: string) {
  const viewer = await requireUser();
  const id = z.string().uuid().parse(ingredientId);
  await togglePantry(viewer.familyId, id);
  revalidatePath("/", "layout");
}

async function setSubstituteActionImpl(formData: FormData) {
  const viewer = await requireUser();
  const ingredientId = z.string().uuid().parse(formData.get("ingredientId"));
  const tag = z.string().max(40).parse(formData.get("tag"));
  const name = z.string().trim().min(1).max(120).parse(formData.get("substitute"));
  if (!(await allow(`substitute:${viewer.userId}`, 40, 3600))) throw new UserError(TOO_MANY);
  const [exists] = await db.select({ id: ingredients.id }).from(ingredients).where(eq(ingredients.id, ingredientId));
  if (!exists) throw new UserError("We couldn’t find that ingredient.");
  await setSubstitute(viewer.familyId, ingredientId, tag, name, newIngredientGuard(viewer.userId));
  expireLibraryFromAction();
  revalidatePath("/", "layout");
}
export const setSubstituteAction = guarded(setSubstituteActionImpl);

export async function markNotificationsRead() {
  const viewer = await requireUser();
  await markAllRead(viewer.userId);
  revalidatePath("/notifications");
  revalidatePath("/", "layout");
}
