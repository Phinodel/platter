import "server-only";
import { and, count, eq, isNull, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { apiTokens, families, favourites, householdMembers, notifications, planApprovals, planComments, profiles, ratings, recipeReports, recipes, recipeShares, joinRequests } from "@/lib/db/schema";

// Removes the person and their personal rows. A family they were the last member of goes with them (plans,
// pantry, members). Recipes they shared stay in the library, without any link to a name.
export const deleteAccountData = (userId: string, familyId: string) =>
  db.transaction(async (tx) => {
    const [others] = await tx.select({ n: count() }).from(profiles).where(and(eq(profiles.familyId, familyId), ne(profiles.id, userId)));
    await tx.delete(favourites).where(eq(favourites.userId, userId));
    await tx.delete(ratings).where(eq(ratings.userId, userId));
    await tx.delete(notifications).where(eq(notifications.userId, userId));
    await tx.delete(planApprovals).where(eq(planApprovals.userId, userId));
    await tx.delete(planComments).where(eq(planComments.userId, userId));
    await tx.delete(joinRequests).where(eq(joinRequests.userId, userId));
    await tx.delete(recipeShares).where(eq(recipeShares.userId, userId));
    await tx.delete(apiTokens).where(eq(apiTokens.userId, userId));
    await tx.delete(recipeReports).where(eq(recipeReports.reporterId, userId));
    await tx.update(householdMembers).set({ userId: null }).where(eq(householdMembers.userId, userId));
    await tx.delete(profiles).where(eq(profiles.id, userId));
    // Shared recipes stay, but lose the name credit and the link to the account.
    await tx.update(recipes).set({ credit: null, createdBy: "deleted" }).where(eq(recipes.createdBy, userId));
    if (Number(others.n) === 0) {
      await tx.delete(families).where(eq(families.id, familyId)); // plans (and their entries) go with it
      // Saved links are private to the family: they must not outlive it.
      await tx.delete(recipes).where(and(eq(recipes.private, true), isNull(recipes.ownerFamilyId)));
    }
  });
