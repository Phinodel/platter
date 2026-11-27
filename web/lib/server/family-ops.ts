import "server-only";
import { randomBytes } from "node:crypto";
import { and, count, eq, gt, inArray, lt, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  customisationIngredients, families, familySubstitutes, householdMembers, joinRequests, notifications, mealPlans, pantryStaples, profiles, recipeCustomisations, recipes,
} from "@/lib/db/schema";
import { inviteCodeFrom, joinMoves } from "@/lib/domain/family";
import { notifyOthers } from "@/lib/server/plan-ops";
import { todayParis, weekStartFor } from "@/lib/domain/dates";
import { UserError } from "@/lib/domain/action-result";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
const MAX_CODE_ATTEMPTS = 5;

const trySetCode = async (familyId: string, code: string): Promise<boolean> => {
  try {
    await db.update(families).set({ inviteCode: code, inviteCreatedAt: new Date() }).where(eq(families.id, familyId));
    return true;
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return false;
    throw e;
  }
};

const claimCode = async (familyId: string, attempt = 0): Promise<string> => {
  if (attempt >= MAX_CODE_ATTEMPTS) throw new Error("Could not create an invite code");
  const code = inviteCodeFrom(randomBytes(8));
  return (await trySetCode(familyId, code)) ? code : claimCode(familyId, attempt + 1);
};

// A code works once and for 3 days: a leaked code is worth little.
export const INVITE_DAYS = 3;
const inviteExpiry = (created: Date) => new Date(created.getTime() + INVITE_DAYS * 86_400_000);

// Returns the current code, making a new one when there is none or it has expired.
export const ensureInviteCode = async (familyId: string): Promise<{ code: string; expires: Date }> => {
  const [f] = await db.select({ code: families.inviteCode, at: families.inviteCreatedAt }).from(families).where(eq(families.id, familyId));
  if (f?.code && inviteExpiry(f.at) > new Date()) return { code: f.code, expires: inviteExpiry(f.at) };
  const code = await claimCode(familyId);
  return { code, expires: inviteExpiry(new Date()) };
};

export const regenerateInviteCode = (familyId: string) => claimCode(familyId);

export const findFamilyByCode = async (code: string) => {
  const [f] = await db.select().from(families).where(eq(families.inviteCode, code.trim().toUpperCase()));
  return f && inviteExpiry(f.inviteCreatedAt) > new Date() ? f : null;
};

export const familySummary = async (familyId: string) => {
  const [[members], [plans]] = await Promise.all([
    db.select({ n: count() }).from(profiles).where(eq(profiles.familyId, familyId)),
    db.select({ n: count() }).from(mealPlans).where(eq(mealPlans.familyId, familyId)),
  ]);
  return { members: Number(members.n), plans: Number(plans.n) };
};

const deleteIfEmpty = async (tx: Tx, familyId: string): Promise<boolean> => {
  const [left] = await tx.select({ n: count() }).from(profiles).where(eq(profiles.familyId, familyId));
  if (Number(left.n) > 0) return false;
  await tx.delete(customisationIngredients).where(eq(customisationIngredients.familyId, familyId));
  await tx.delete(families).where(eq(families.id, familyId));
  return true;
};

export type JoinResult = { recipesMoved: number; plansMoved: number; plansKept: number; familyDeleted: boolean };

export const joinFamily = (userId: string, targetFamilyId: string, bringHistory: boolean, targetWeekDay: number): Promise<JoinResult> =>
  db.transaction(async (tx) => {
    const [me] = await tx.select().from(profiles).where(eq(profiles.id, userId));
    const oldF = me.familyId;
    if (oldF === targetFamilyId) throw new UserError("You are already in this family");

    const [others] = await tx.select({ n: count() }).from(profiles).where(and(eq(profiles.familyId, oldF), ne(profiles.id, userId)));
    const alone = Number(others.n) === 0;
    const thisWeek = weekStartFor(todayParis(), targetWeekDay);

    const ownRecipes = await tx.select({ id: recipes.id, createdBy: recipes.createdBy }).from(recipes).where(eq(recipes.ownerFamilyId, oldF));
    const custs = await tx.select({ recipeId: recipeCustomisations.recipeId, updatedBy: recipeCustomisations.updatedBy }).from(recipeCustomisations).where(eq(recipeCustomisations.familyId, oldF));
    const targetCusts = await tx.select({ recipeId: recipeCustomisations.recipeId }).from(recipeCustomisations).where(eq(recipeCustomisations.familyId, targetFamilyId));
    const plans = await tx.select({ id: mealPlans.id, weekStart: mealPlans.weekStart, createdBy: mealPlans.createdBy }).from(mealPlans).where(eq(mealPlans.familyId, oldF));
    const targetPlans = await tx.select({ weekStart: mealPlans.weekStart }).from(mealPlans).where(eq(mealPlans.familyId, targetFamilyId));

    const moves = joinMoves({
      userId, alone, bringHistory, thisWeek,
      recipes: ownRecipes,
      customisations: custs,
      customisedInTarget: new Set(targetCusts.map((c) => c.recipeId)),
      plans,
      targetWeeks: new Set(targetPlans.map((p) => p.weekStart)),
    });

    if (moves.recipeIds.length) {
      await tx.update(recipes).set({ ownerFamilyId: targetFamilyId }).where(inArray(recipes.id, moves.recipeIds));
    }
    if (moves.customisationsDrop.length) {
      await tx.delete(customisationIngredients).where(and(eq(customisationIngredients.familyId, oldF), inArray(customisationIngredients.recipeId, moves.customisationsDrop)));
      await tx.delete(recipeCustomisations).where(and(eq(recipeCustomisations.familyId, oldF), inArray(recipeCustomisations.recipeId, moves.customisationsDrop)));
    }
    if (moves.customisationsMove.length) {
      // the ingredient lines follow their parent row (ON UPDATE CASCADE)
      await tx.update(recipeCustomisations).set({ familyId: targetFamilyId }).where(and(eq(recipeCustomisations.familyId, oldF), inArray(recipeCustomisations.recipeId, moves.customisationsMove)));
    }
    if (alone) {
      const pantry = await tx.select().from(pantryStaples).where(eq(pantryStaples.familyId, oldF));
      if (pantry.length) {
        await tx.insert(pantryStaples).values(pantry.map((p) => ({ familyId: targetFamilyId, ingredientId: p.ingredientId }))).onConflictDoNothing();
      }
      const subs = await tx.select().from(familySubstitutes).where(eq(familySubstitutes.familyId, oldF));
      if (subs.length) await tx.insert(familySubstitutes).values(subs.map((x) => ({ ...x, familyId: targetFamilyId }))).onConflictDoNothing();
      await tx.update(householdMembers).set({ familyId: targetFamilyId }).where(eq(householdMembers.familyId, oldF));
    }
    if (moves.planIds.length) {
      await tx.update(mealPlans).set({ familyId: targetFamilyId }).where(inArray(mealPlans.id, moves.planIds));
    }

    await tx.update(profiles).set({ familyId: targetFamilyId }).where(eq(profiles.id, userId));
    const familyDeleted = await deleteIfEmpty(tx, oldF);
    return {
      recipesMoved: moves.recipeIds.length,
      plansMoved: moves.planIds.length,
      plansKept: moves.plansKept,
      familyDeleted,
    };
  });

export const leaveFamily = (userId: string, name: string, oldFamilyId: string) =>
  db.transaction(async (tx) => {
    const [fam] = await tx.insert(families).values({ name: `${name}'s family` }).returning({ id: families.id });
    await tx.update(profiles).set({ familyId: fam.id }).where(eq(profiles.id, userId));
    await deleteIfEmpty(tx, oldFamilyId);
    return fam.id;
  });


// --- Joining needs a member's OK: entering a code only files a request; the code is spent right away.

// Spends the code (so two people racing with it cannot both use it) and files the request. Returns the family, or null.
export const requestJoin = async (userId: string, name: string, code: string, bringHistory: boolean) => {
  const since = new Date(Date.now() - INVITE_DAYS * 86_400_000);
  const target = await db.transaction(async (tx) => {
    const [spent] = await tx.update(families).set({ inviteCode: null })
      .where(and(eq(families.inviteCode, code.trim().toUpperCase()), gt(families.inviteCreatedAt, since))).returning({ id: families.id, name: families.name });
    if (!spent) return null;
    const [me] = await tx.select({ familyId: profiles.familyId }).from(profiles).where(eq(profiles.id, userId));
    if (!me || me.familyId === spent.id) throw new UserError("You are already in this family");
    await tx.insert(joinRequests).values({ userId, familyId: spent.id, bringHistory })
      .onConflictDoUpdate({ target: joinRequests.userId, set: { familyId: spent.id, bringHistory, createdAt: new Date() } });
    return spent;
  });
  if (target) await notifyOthers(target.id, userId, "join_request", { by: name });
  return target;
};

export const myJoinRequest = async (userId: string) => {
  const [r] = await db.select({ familyName: families.name, familyId: families.id, createdAt: joinRequests.createdAt })
    .from(joinRequests).innerJoin(families, eq(families.id, joinRequests.familyId)).where(eq(joinRequests.userId, userId));
  return r ?? null;
};

export const pendingRequests = (familyId: string) =>
  db.select({ userId: joinRequests.userId, name: profiles.displayName, createdAt: joinRequests.createdAt })
    .from(joinRequests).innerJoin(profiles, eq(profiles.id, joinRequests.userId)).where(eq(joinRequests.familyId, familyId)).orderBy(joinRequests.createdAt);

export const cancelJoinRequest = (userId: string) => db.delete(joinRequests).where(eq(joinRequests.userId, userId));

// A member of the family accepts or declines. Only requests addressed to the caller's own family can be decided.
export const decideJoin = async (requesterId: string, approverFamilyId: string, approverName: string, accept: boolean): Promise<boolean> => {
  const [req] = await db.delete(joinRequests).where(and(eq(joinRequests.userId, requesterId), eq(joinRequests.familyId, approverFamilyId))).returning();
  if (!req) return false;
  if (accept) {
    const [fam] = await db.select().from(families).where(eq(families.id, approverFamilyId));
    await joinFamily(requesterId, approverFamilyId, req.bringHistory, fam.weekStartDay);
  }
  await db.insert(notifications).values({ userId: requesterId, type: accept ? "join_accepted" : "join_declined", payload: { by: approverName } });
  return true;
};

export const dropOldJoinRequests = () => db.delete(joinRequests).where(lt(joinRequests.createdAt, new Date(Date.now() - INVITE_DAYS * 86_400_000)));
