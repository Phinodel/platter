import "server-only";
import { cookies } from "next/headers";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { families, mealPlans } from "@/lib/db/schema";

export const GUEST_COOKIE = "guest";
export const NO_FAMILY = "00000000-0000-0000-0000-000000000000";

export const guestToken = async (): Promise<string | null> => (await cookies()).get(GUEST_COOKIE)?.value ?? null;

export const findGuestFamily = async (token: string): Promise<string | null> => {
  const [f] = await db.select({ id: families.id }).from(families).where(eq(families.guestToken, token));
  return f?.id ?? null;
};

// Only called on the first write, so page views and bots never create rows.
export const ensureGuestFamily = async (token: string): Promise<string> => {
  await db.insert(families).values({ name: "Guest", guestToken: token }).onConflictDoNothing({ target: families.guestToken });
  const [f] = await db.select({ id: families.id }).from(families).where(eq(families.guestToken, token));
  return f.id;
};

export const claimGuestPlans = async (token: string | null, userId: string, familyId: string): Promise<void> => {
  if (!token) return;
  const [guest] = await db.select({ id: families.id }).from(families).where(eq(families.guestToken, token));
  if (!guest || guest.id === familyId) return;
  const plans = await db.select({ id: mealPlans.id, weekStart: mealPlans.weekStart }).from(mealPlans).where(eq(mealPlans.familyId, guest.id));
  const taken = new Set((await db.select({ w: mealPlans.weekStart }).from(mealPlans).where(eq(mealPlans.familyId, familyId))).map((r) => r.w));
  const movable = plans.filter((p) => !taken.has(p.weekStart));
  if (movable.length) {
    await db.update(mealPlans).set({ familyId, createdBy: userId }).where(inArray(mealPlans.id, movable.map((p) => p.id)));
  }
  if (movable.length === plans.length) await db.delete(families).where(eq(families.id, guest.id));
};
