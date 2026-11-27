"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, isNull, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { favourites, planEntries, recipes } from "@/lib/db/schema";
import { currentUserOrNull, requireUser, requireWriter } from "@/lib/server/session";
import { noteShareActivity } from "@/lib/server/shares";
import { isAdminEmail } from "@/lib/server/admin";
import { z } from "zod";
import type { FormResult } from "@/app/actions/account";
import { ingredientRowSchema, parseDraft, type IngredientRow, type RecipeDraft } from "@/lib/domain/recipe-draft";
import { findMatches, insertLinkRecipe, insertRecipe, newIngredientGuard, saveFamilyVersion, updateLinkRecipe, updateRecipe } from "@/lib/server/recipe-write";

const customisationSchema = z.object({ ingredients: z.array(ingredientRowSchema).max(150) });
import { identicalMatchId, type Match } from "@/lib/domain/duplicates";
import { isPublicHttpUrl, parseUrl } from "@/lib/domain/url-guard";
import { importFromHtml } from "@/lib/domain/recipe-import";
import { safeFetchHtml } from "@/lib/server/safe-fetch";
import { creditFor, CUSTOMISE_NEED } from "@/lib/domain/rewards";
import { contributionCount } from "@/lib/server/rewards";
import { allow, TOO_MANY } from "@/lib/server/rate-limit";
import { expireLibraryFromAction } from "@/lib/server/library-cache";
import { parseLine } from "@/lib/domain/ingredient-line";
import { getFamily, workingWeek } from "@/lib/server/queries";
import { assertRoom, ensurePlan } from "@/lib/server/plan-ops";
import { errorMessage, guarded, UserError } from "@/lib/domain/action-result";

export type SaveResult = { matches: Match[] } | { error: string };

export async function saveRecipe(json: string): Promise<SaveResult> {
  const viewer = await requireUser();
  if (!(await allow(`save:${viewer.userId}`, 30, 3600))) return { error: TOO_MANY };
  try {
    const draft = parseDraft(json);
    const matches = await findMatches(draft);
    if (matches.length) return { matches };
    const id = await insertRecipe(draft, viewer.familyId, viewer.userId, null, creditFor(viewer.name, draft.shareFullName), newIngredientGuard(viewer.userId));
    expireLibraryFromAction();
    redirect(`/recipes/${id}`);
  } catch (e) {
    const error = errorMessage(e);
    if (error) return { error };
    throw e;
  }
}

export async function chooseExisting(recipeId: string) {
  await requireUser();
  redirect(`/recipes/${z.string().uuid().parse(recipeId)}`);
}

const requireCustomising = async (userId: string) => {
  if ((await contributionCount(userId)) < CUSTOMISE_NEED) throw new UserError("Share a recipe of your own first to unlock “Our version”.");
};

async function customiseExistingImpl(recipeId: string, json: string) {
  const viewer = await requireUser();
  await requireCustomising(viewer.userId);
  z.string().uuid().parse(recipeId);
  const draft = parseDraft(json);
  const [base] = await db.select({ id: recipes.id }).from(recipes).where(and(eq(recipes.id, recipeId), isNull(recipes.archivedAt), isNull(recipes.hiddenAt), eq(recipes.private, false)));
  if (!base) throw new UserError("That recipe isn’t available any more.");
  await saveFamilyVersion(recipeId, viewer.familyId, viewer.userId, draft.ingredients, undefined, newIngredientGuard(viewer.userId));
  expireLibraryFromAction();
  redirect(`/recipes/${recipeId}`);
}

async function saveAnywayImpl(json: string, matchId: string | null) {
  const viewer = await requireUser();
  if (!(await allow(`save:${viewer.userId}`, 30, 3600))) throw new UserError(TOO_MANY);
  const draft: RecipeDraft = parseDraft(json);
  const variantOf = matchId ? z.string().uuid().parse(matchId) : (identicalMatchId(await findMatches(draft)) ?? null);
  const id = await insertRecipe(draft, viewer.familyId, viewer.userId, variantOf, creditFor(viewer.name, draft.shareFullName), newIngredientGuard(viewer.userId));
  expireLibraryFromAction();
  redirect(`/recipes/${id}`);
}

async function updateRecipeImpl(recipeId: string, json: string) {
  const viewer = await requireUser();
  z.string().uuid().parse(recipeId);
  const [r] = await db.select({ owner: recipes.ownerFamilyId }).from(recipes).where(eq(recipes.id, recipeId));
  if (!r || r.owner !== viewer.familyId) throw new UserError("Only the creating family can edit this recipe.");
  await updateRecipe(recipeId, parseDraft(json), newIngredientGuard(viewer.userId));
  expireLibraryFromAction();
  redirect(`/recipes/${recipeId}`);
}

async function saveCustomisationImpl(recipeId: string, json: string, note: string) {
  const viewer = await requireUser();
  await requireCustomising(viewer.userId);
  const [open] = await db.select({ id: recipes.id }).from(recipes).where(and(eq(recipes.id, z.string().uuid().parse(recipeId)), eq(recipes.private, false)));
  if (!open) throw new UserError("That recipe isn’t available any more.");
  const { ingredients: rows } = customisationSchema.parse(JSON.parse(json));
  const cleanNote = z.string().trim().max(1000).parse(note);
  await saveFamilyVersion(recipeId, viewer.familyId, viewer.userId, rows, cleanNote || null, newIngredientGuard(viewer.userId));
  expireLibraryFromAction();
  redirect(`/recipes/${recipeId}`);
}

async function archiveRecipeImpl(recipeId: string, back: "admin" | "recipes") {
  const viewer = await requireUser();
  z.string().uuid().parse(recipeId);
  const [r] = await db.select({ owner: recipes.ownerFamilyId }).from(recipes).where(eq(recipes.id, recipeId));
  // Admins (ADMIN_EMAILS) may remove any shared recipe, e.g. a starter recipe nobody owns.
  const admin = isAdminEmail((await currentUserOrNull())?.email);
  if (!r || (r.owner !== viewer.familyId && !admin)) throw new UserError("Only the creating family can delete this recipe");
  await db.update(recipes).set({ archivedAt: new Date(), instructions: [], sourceUrl: null, freezerFriendly: false, fridgeDays: null }).where(eq(recipes.id, recipeId));
  expireLibraryFromAction();
  redirect(back === "admin" ? "/admin" : "/recipes");
}

async function toggleFavouriteImpl(recipeId: string, shareToken?: string) {
  const viewer = await requireUser();
  z.string().uuid().parse(recipeId);
  const [existing] = await db.select().from(favourites).where(and(eq(favourites.userId, viewer.userId), eq(favourites.recipeId, recipeId)));
  if (existing) await db.delete(favourites).where(and(eq(favourites.userId, viewer.userId), eq(favourites.recipeId, recipeId)));
  else {
    const [visible] = await db.select({ id: recipes.id }).from(recipes).where(and(eq(recipes.id, recipeId), isNull(recipes.hiddenAt), or(eq(recipes.private, false), eq(recipes.ownerFamilyId, viewer.familyId))));
    if (!visible) throw new UserError("That recipe isn’t available any more.");
    await db.insert(favourites).values({ userId: viewer.userId, recipeId });
    // From someone's shared page: let them know. Never blocks the favourite itself.
    if (shareToken && shareToken.length <= 100) await noteShareActivity(shareToken, viewer, "fav").catch(() => {});
  }
  revalidatePath("/", "layout");
}

async function addToNextPlanImpl(recipeId: string) {
  const viewer = await requireWriter();
  z.string().uuid().parse(recipeId);
  const fam = await getFamily(viewer.familyId);
  const next = await workingWeek(viewer.familyId, fam.weekStartDay);
  const [r] = await db.select({ f: recipes.batchFriendly }).from(recipes).where(and(eq(recipes.id, recipeId), isNull(recipes.archivedAt), isNull(recipes.hiddenAt), or(eq(recipes.private, false), eq(recipes.ownerFamilyId, viewer.familyId))));
  if (!r) throw new UserError("That recipe isn’t available any more.");
  const plan = await ensurePlan(viewer.familyId, viewer.userId, next);
  await assertRoom(plan.id, 1);
  await db.insert(planEntries).values({ planId: plan.id, recipeId, kind: r?.f ? "batch" : "fresh", meals: 1 });
  redirect(`/plan/${next}`);
}

export type ImportResult = { error: string } | { title: string; servings: number; prepMinutes: number; instructions: string[]; ingredients: IngredientRow[]; sourceUrl: string };

const toIngredientRows = (lines: string[]): IngredientRow[] =>
  lines.flatMap((line) => {
    const p = parseLine(line);
    return p ? [{ name: p.name, quantity: p.quantity, unit: p.unit, note: p.note, category: "other" as const, contains: [], optional: false }] : [];
  });

export async function importRecipe(url: string): Promise<ImportResult> {
  const viewer = await requireUser();
  if (!(await allow(`import:${viewer.userId}`, 20, 3600))) return { error: TOO_MANY };
  const u = parseUrl(url);
  if (!u) return { error: "That doesn’t look like a link." };
  if (!isPublicHttpUrl(u)) return { error: "Only public web links work here." };
  const page = await safeFetchHtml(u);
  if ("error" in page) return page;
  const parsed = importFromHtml(page.html);
  if (!parsed) return { error: "No recipe found on that page. You can paste it in by hand instead." };
  return { ...parsed, ingredients: toIngredientRows(parsed.ingredients), sourceUrl: u.toString() };
}


const linkSchema = z.object({
  title: z.string().trim().min(1).max(200),
  url: z.string().trim().max(2000).refine((u) => /^https?:\/\//i.test(u), "Must be an http(s) link"),
  note: z.string().trim().max(300),
});

const readLink = (formData: FormData) => linkSchema.safeParse({ title: formData.get("title"), url: formData.get("url"), note: formData.get("note") ?? "" });

// A video or social post saved as a private reference: only your own family ever sees it.
export async function saveLinkRecipe(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const viewer = await requireUser();
  if (!(await allow(`save:${viewer.userId}`, 30, 3600))) return { error: TOO_MANY };
  const d = readLink(formData);
  if (!d.success) return { error: "Give it a title and a link that starts with http:// or https://." };
  const id = await insertLinkRecipe({ ...d.data, note: d.data.note || null }, viewer.familyId, viewer.userId);
  expireLibraryFromAction();
  redirect(`/recipes/${id}`);
}

export async function updateLinkRecipeAction(recipeId: string, _prev: FormResult, formData: FormData): Promise<FormResult> {
  const viewer = await requireUser();
  const d = readLink(formData);
  const id = z.string().uuid().safeParse(recipeId);
  if (!d.success || !id.success) return { error: "Give it a title and a link that starts with http:// or https://." };
  await updateLinkRecipe(id.data, viewer.familyId, { ...d.data, note: d.data.note || null });
  expireLibraryFromAction();
  redirect(`/recipes/${recipeId}`);
}
export const addToNextPlan = guarded(addToNextPlanImpl);
export const customiseExisting = guarded(customiseExistingImpl);
export const saveAnyway = guarded(saveAnywayImpl);
export const updateRecipeAction = guarded(updateRecipeImpl);
export const saveCustomisation = guarded(saveCustomisationImpl);
export const toggleFavourite = guarded(toggleFavouriteImpl);
export const archiveRecipe = guarded((recipeId: string) => archiveRecipeImpl(recipeId, "recipes"));
export const archiveRecipeFromAdmin = guarded((recipeId: string) => archiveRecipeImpl(recipeId, "admin"));
