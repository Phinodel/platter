import "server-only";
import { cache } from "react";
import { and, asc, eq, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { recipes, recipeSlugHistory } from "@/lib/db/schema";
import { isUuid, pickSlug, slugFits, slugify } from "@/lib/domain/slug";

type Q = Pick<typeof db, "select" | "execute" | "insert" | "delete">;

// A free address for a title. Slugs a recipe used to have stay reserved for it (so old links never point at another recipe).
// ponytail: two simultaneous saves of the same title can pick the same slug; the unique constraint then rejects the second one and it can be retried.
export const freeSlug = async (q: Q, title: string, selfId?: string): Promise<string> => {
  const base = slugify(title);
  const like = `${base}-%`; // base holds only a-z, 0-9 and "-": nothing to escape
  const rows = await q.execute(sql`
    select slug from recipes where (slug = ${base} or slug like ${like}) and id is distinct from ${selfId ?? null}::uuid
    union select slug from recipe_slug_history where (slug = ${base} or slug like ${like}) and recipe_id is distinct from ${selfId ?? null}::uuid`);
  return pickSlug(title, new Set((rows.rows as { slug: string }[]).map((r) => r.slug)));
};

// On edit: a new title that no longer fits the address gets a new one, and the old one keeps redirecting.
export const renameSlug = async (q: Q, recipeId: string, title: string) => {
  const [cur] = await q.select({ slug: recipes.slug, isPrivate: recipes.private }).from(recipes).where(eq(recipes.id, recipeId));
  if (!cur || cur.isPrivate || (cur.slug && slugFits(cur.slug, title))) return;
  const next = await freeSlug(q, title, recipeId);
  if (cur.slug) await q.insert(recipeSlugHistory).values({ slug: cur.slug, recipeId }).onConflictDoNothing();
  await q.delete(recipeSlugHistory).where(and(eq(recipeSlugHistory.slug, next), eq(recipeSlugHistory.recipeId, recipeId)));
  await (q as typeof db).update(recipes).set({ slug: next }).where(and(eq(recipes.id, recipeId), ne(recipes.private, true)));
};

export const slugOf = async (id: string): Promise<string | null> => (await db.select({ slug: recipes.slug }).from(recipes).where(eq(recipes.id, id)))[0]?.slug ?? null;

export type RecipeRef = { id: string; slug: string | null };

// A recipe address is a slug, an old slug or (as before) the id. Returns the recipe's id and its current slug.
export const resolveRecipe = cache(async (param: string): Promise<RecipeRef | null> => {
  if (param.length > 200) return null;
  if (isUuid(param)) {
    const [r] = await db.select({ id: recipes.id, slug: recipes.slug }).from(recipes).where(eq(recipes.id, param));
    return r ?? null;
  }
  const [r] = await db.select({ id: recipes.id, slug: recipes.slug }).from(recipes).where(eq(recipes.slug, param));
  if (r) return r;
  const [h] = await db.select({ id: recipes.id, slug: recipes.slug }).from(recipeSlugHistory)
    .innerJoin(recipes, eq(recipes.id, recipeSlugHistory.recipeId)).where(eq(recipeSlugHistory.slug, param));
  return h ?? null;
});

// One-off and safe to repeat: gives every public recipe without an address one, oldest first (so the first "Leek soup" gets the plain name).
export const backfillSlugs = async (): Promise<number> => {
  const rows = await db.select({ id: recipes.id, title: recipes.title }).from(recipes)
    .where(and(isNull(recipes.slug), eq(recipes.private, false))).orderBy(asc(recipes.createdAt), asc(recipes.id));
  if (!rows.length) return 0;
  const taken = new Set<string>([
    ...(await db.select({ s: recipes.slug }).from(recipes).where(isNotNull(recipes.slug))).map((r) => r.s as string),
    ...(await db.select({ s: recipeSlugHistory.slug }).from(recipeSlugHistory)).map((r) => r.s),
  ]);
  for (const r of rows) {
    const slug = pickSlug(r.title, taken);
    taken.add(slug);
    await db.update(recipes).set({ slug }).where(and(eq(recipes.id, r.id), isNull(recipes.slug)));
  }
  return rows.length;
};
