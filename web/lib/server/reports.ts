import "server-only";
import { and, count, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { notifications, recipeReports, recipes } from "@/lib/db/schema";
import { REPORT_HIDE_AT, type REPORT_REASONS } from "@/lib/domain/lists";

type Reason = (typeof REPORT_REASONS)[number];

// One report per person per recipe (a new one replaces the old). Enough open reports hide the recipe until an admin looks.
export const fileReport = async (
  recipeId: string, reporter: { userId: string; familyId: string }, reason: Reason, note: string | null,
): Promise<{ ok: true; hidden: boolean } | { ok: false; error: string }> => {
  const [r] = await db.select({ owner: recipes.ownerFamilyId, createdBy: recipes.createdBy, title: recipes.title }).from(recipes)
    .where(and(eq(recipes.id, recipeId), isNull(recipes.archivedAt), isNull(recipes.hiddenAt), eq(recipes.private, false)));
  if (!r) return { ok: false, error: "That recipe is not available any more." };
  if (r.owner === reporter.familyId || r.createdBy === reporter.userId) return { ok: false, error: "That one is yours. Edit or delete it instead." };

  await db.insert(recipeReports).values({ recipeId, reporterId: reporter.userId, reason, note })
    .onConflictDoUpdate({ target: [recipeReports.recipeId, recipeReports.reporterId], set: { reason, note, resolvedAt: null, createdAt: new Date() } });
  const [open] = await db.select({ n: count() }).from(recipeReports).where(and(eq(recipeReports.recipeId, recipeId), isNull(recipeReports.resolvedAt)));
  if (Number(open.n) < REPORT_HIDE_AT) return { ok: true, hidden: false };
  await db.update(recipes).set({ hiddenAt: new Date() }).where(eq(recipes.id, recipeId));
  await db.insert(notifications).values({ userId: r.createdBy, type: "recipe_hidden", payload: { title: r.title } });
  return { ok: true, hidden: true };
};
