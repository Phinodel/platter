import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, asc, count, eq, gt, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { UserError } from "@/lib/domain/action-result";
import { customisationIngredients, favourites, notifications, profiles, recipeCustomisations, recipes, recipeShares } from "@/lib/db/schema";

export const SHARE_DAYS = 7;
export const SHARE_TOKEN = /^[A-Za-z0-9_-]{43}$/;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const open = and(isNull(recipes.archivedAt), isNull(recipes.hiddenAt), eq(recipes.private, false));

// One live link per person: making a new one replaces the old one. Expired links are swept here too.
export const createShare = async (userId: string, familyId: string): Promise<string> => {
  await db.delete(recipeShares).where(lt(recipeShares.expiresAt, new Date()));
  const token = randomBytes(32).toString("base64url");
  const row = { tokenHash: hash(token), familyId, expiresAt: new Date(Date.now() + SHARE_DAYS * 86_400_000), createdAt: new Date() };
  await db.insert(recipeShares).values({ ...row, userId }).onConflictDoUpdate({ target: recipeShares.userId, set: row });
  return token;
};

export const findShare = async (token: string) => {
  if (!SHARE_TOKEN.test(token)) return null;
  const [s] = await db.select({ userId: recipeShares.userId, familyId: recipeShares.familyId, expiresAt: recipeShares.expiresAt, name: profiles.displayName })
    .from(recipeShares).leftJoin(profiles, eq(profiles.id, recipeShares.userId))
    .where(and(eq(recipeShares.tokenHash, hash(token)), gt(recipeShares.expiresAt, new Date())));
  return s ?? null;
};

// Everything the link shows: the recipes this person added, and their family's own versions of library recipes.
export const sharedBy = async (s: { userId: string; familyId: string }) => {
  const [list, versions] = await Promise.all([
    db.select({ id: recipes.id, slug: recipes.slug, title: recipes.title, type: recipes.type, cuisine: recipes.cuisine, prepMinutes: recipes.prepMinutes }).from(recipes)
      .where(and(eq(recipes.createdBy, s.userId), open)).orderBy(asc(recipes.title)),
    db.select({ id: recipes.id, slug: recipes.slug, title: recipes.title, note: recipeCustomisations.note }).from(recipeCustomisations)
      .innerJoin(recipes, eq(recipes.id, recipeCustomisations.recipeId))
      .where(and(eq(recipeCustomisations.familyId, s.familyId), open)).orderBy(asc(recipes.title)),
  ]);
  return { recipes: list, versions };
};

// Copies the sender's "Our version" of one recipe into the receiver's family. Never overwrites a version they already have.
export const copyVersion = (token: string, recipeId: string, familyId: string, userId: string) =>
  db.transaction(async (tx) => {
    const s = await findShare(token);
    if (!s) throw new UserError("This link no longer works.");
    if (s.familyId === familyId) throw new UserError("That is already your family’s version.");
    const [c] = await tx.select({ note: recipeCustomisations.note }).from(recipeCustomisations).innerJoin(recipes, eq(recipes.id, recipeCustomisations.recipeId))
      .where(and(eq(recipeCustomisations.recipeId, recipeId), eq(recipeCustomisations.familyId, s.familyId), open));
    if (!c) throw new UserError("Not found");
    const [mine] = await tx.select({ n: recipeCustomisations.recipeId }).from(recipeCustomisations).where(and(eq(recipeCustomisations.recipeId, recipeId), eq(recipeCustomisations.familyId, familyId)));
    if (mine) throw new UserError("You already have your own version of this recipe.");
    // A double click can race past the check above: the primary key settles it.
    const made = await tx.insert(recipeCustomisations).values({ recipeId, familyId, note: c.note, updatedBy: userId }).onConflictDoNothing().returning({ id: recipeCustomisations.recipeId });
    if (!made.length) throw new UserError("You already have your own version of this recipe.");
    const rows = await tx.select().from(customisationIngredients).where(and(eq(customisationIngredients.recipeId, recipeId), eq(customisationIngredients.familyId, s.familyId)));
    if (rows.length) await tx.insert(customisationIngredients).values(rows.map((r) => ({ ...r, familyId })));
  });

// Tells the sharer what a visitor did with their link. One unread notification per visitor, updated as they go on
// ("Rita favourited 3 of your recipes and copied 1 version"), so a busy visitor never floods the bell.
// Favourites are recounted rather than incremented: switching a heart on and off cannot inflate the number.
export const noteShareActivity = async (token: string, visitor: { userId: string; familyId: string; name: string }, kind: "fav" | "copy") => {
  const s = await findShare(token);
  if (!s || s.familyId === visitor.familyId || s.userId === visitor.userId) return;
  const [{ n }] = await db.select({ n: count() }).from(favourites).innerJoin(recipes, eq(recipes.id, favourites.recipeId))
    .where(and(eq(favourites.userId, visitor.userId), eq(recipes.createdBy, s.userId), eq(recipes.private, false)));
  const unread = and(eq(notifications.userId, s.userId), eq(notifications.type, "share_activity"), isNull(notifications.readAt), sql`${notifications.payload}->>'byId' = ${visitor.userId}`);
  const [prev] = await db.select({ payload: notifications.payload }).from(notifications).where(unread);
  const copies = ((prev?.payload as { copies?: number } | undefined)?.copies ?? 0) + (kind === "copy" ? 1 : 0);
  const payload = { byId: visitor.userId, by: visitor.name, favs: Number(n), copies };
  if (prev) await db.update(notifications).set({ payload, createdAt: new Date() }).where(unread);
  else await db.insert(notifications).values({ userId: s.userId, type: "share_activity", payload });
};
