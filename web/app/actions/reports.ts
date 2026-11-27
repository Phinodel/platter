"use server";
import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { recipeReports, recipes } from "@/lib/db/schema";
import { fileReport } from "@/lib/server/reports";
import { requireUser } from "@/lib/server/session";
import { requireAdmin } from "@/lib/server/admin";
import { allow, TOO_MANY } from "@/lib/server/rate-limit";
import { expireLibraryFromAction } from "@/lib/server/library-cache";
import { REPORT_REASONS } from "@/lib/domain/lists";
import type { FormResult } from "@/app/actions/account";

export async function reportRecipe(recipeId: string, _prev: FormResult, formData: FormData): Promise<FormResult> {
  const viewer = await requireUser();
  const id = z.string().uuid().safeParse(recipeId);
  const reason = z.enum(REPORT_REASONS).safeParse(formData.get("reason"));
  const note = z.string().trim().max(300).safeParse(formData.get("note") ?? "");
  if (!id.success || !reason.success || !note.success) return { error: "Pick a reason (the note can be up to 300 characters)." };
  if (!(await allow(`report:${viewer.userId}`, 10, 3600))) return { error: TOO_MANY };

  const res = await fileReport(id.data, viewer, reason.data, note.data || null);
  if (!res.ok) return { error: res.error };
  if (res.hidden) {
    expireLibraryFromAction();
    revalidatePath("/recipes");
  }
  return { notice: "Thanks for flagging this. A person will take a look." };
}

export async function setRecipeHidden(recipeId: string, hidden: boolean) {
  await requireAdmin();
  const id = z.string().uuid().parse(recipeId);
  await db.update(recipes).set({ hiddenAt: hidden ? new Date() : null }).where(eq(recipes.id, id));
  if (!hidden) await db.update(recipeReports).set({ resolvedAt: new Date() }).where(and(eq(recipeReports.recipeId, id), isNull(recipeReports.resolvedAt)));
  expireLibraryFromAction();
  revalidatePath("/admin");
}

export async function dismissReports(recipeId: string) {
  await requireAdmin();
  const id = z.string().uuid().parse(recipeId);
  await db.update(recipeReports).set({ resolvedAt: new Date() }).where(and(eq(recipeReports.recipeId, id), isNull(recipeReports.resolvedAt)));
  revalidatePath("/admin");
}
