import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/server/auth";
import { db } from "@/lib/db";
import { families, profiles } from "@/lib/db/schema";
import { allow, clientIp, TOO_MANY } from "@/lib/server/rate-limit";
import { claimGuestPlans, ensureGuestFamily, findGuestFamily, guestToken, NO_FAMILY } from "@/lib/server/guest";
import { UserError } from "@/lib/domain/action-result";

export type Viewer = { userId: string; familyId: string; name: string; guest: boolean };

export const currentUserOrNull = cache(async () => {
  const { data } = await auth.getSession();
  return data?.user ?? null;
});

const profileFor = async (user: { id: string; name?: string | null; email?: string | null }) => {
  const [existing] = await db.select().from(profiles).where(eq(profiles.id, user.id));
  if (existing) return { userId: user.id, familyId: existing.familyId, name: existing.displayName };
  const name = user.name || user.email?.split("@")[0] || "Me";
  try {
    const familyId = await db.transaction(async (tx) => {
      const [fam] = await tx.insert(families).values({ name: `${name}'s family` }).returning({ id: families.id });
      await tx.insert(profiles).values({ id: user.id, displayName: name, familyId: fam.id });
      return fam.id;
    });
    return { userId: user.id, familyId, name };
  } catch (e) {
    // Two requests created the profile at once: the other one won, use its row.
    const [winner] = await db.select().from(profiles).where(eq(profiles.id, user.id));
    if (!winner) throw e;
    return { userId: user.id, familyId: winner.familyId, name: winner.displayName };
  }
};

export const requireUser = cache(async (): Promise<Viewer> => {
  const user = await currentUserOrNull();
  if (!user) redirect("/login");
  return { ...(await profileFor(user)), guest: false };
});

// Runs once, right after someone signs in or signs up: plans made as a guest in this browser move into their family.
export const claimGuestData = async (): Promise<void> => {
  const token = await guestToken();
  if (!token) return;
  const { data } = await auth.getSession();
  if (!data?.user) return;
  const viewer = await profileFor(data.user);
  await claimGuestPlans(token, viewer.userId, viewer.familyId);
};

// Read access: a guest without saved data gets NO_FAMILY (no database row is created).
export const requireViewer = cache(async (): Promise<Viewer> => {
  if (await currentUserOrNull()) return requireUser();
  const token = await guestToken();
  const familyId = (token && (await findGuestFamily(token))) || NO_FAMILY;
  return { userId: `guest:${token ?? "none"}`, familyId, name: "Guest", guest: true };
});

// Write access: creates the guest's family row on first use.
export const requireWriter = async (): Promise<Viewer> => {
  const v = await requireViewer();
  if (!v.guest || v.familyId !== NO_FAMILY) return v;
  const token = await guestToken();
  if (!token) throw new UserError("Enable cookies to plan without an account.");
  // A script can mint endless guest cookies: cap new guest families per address.
  if (!(await allow(`guest:${await clientIp()}`, 10, 3600))) throw new UserError(TOO_MANY);
  return { ...v, familyId: await ensureGuestFamily(token) };
};
