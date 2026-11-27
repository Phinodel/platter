import assert from "node:assert/strict";
import { and } from "drizzle-orm";
import { db, eq, sql } from "@/lib/db";
import * as S from "@/lib/db/schema";
import { parseDraft } from "@/lib/domain/recipe-draft";
import { findMatches, insertLinkRecipe, insertRecipe, newIngredientGuard, saveFamilyVersion, updateRecipe } from "@/lib/server/recipe-write";
import { cachedLibrary, getFamily, getMembers, getPlan, getPlanEntries, getShoppingItems, loadRecipeCards, loadSubstitutes, getPantry, workingWeek, recipeStats } from "@/lib/server/queries";
import { assertRoom, planMeals, pruneOldShopping, ensurePlan, addComment, addSuggestions, listComments, markAllRead, markPlanChanged, planApprovers, setRating, setSubstitute, sharePlan, togglePantry, toggleApproval, unreadCount, listNotifications } from "@/lib/server/plan-ops";
import { createToken, authenticate, revokeToken } from "@/lib/server/api-auth";
import { allow } from "@/lib/server/rate-limit";
import { contributionCount, contributionCounts } from "@/lib/server/rewards";
import { patchHousehold } from "@/lib/server/api-household";
import { loadHousehold } from "@/lib/server/household";
import { addPlanEntry, readPlan, removePlanEntry } from "@/lib/server/api-plan";
import { fileReport } from "@/lib/server/reports";
import { ownedEntry } from "@/lib/server/ownership";
import { backfillSlugs, resolveRecipe } from "@/lib/server/slug";
import { copyVersion, createShare, findShare, noteShareActivity, sharedBy } from "@/lib/server/shares";
import { deleteAccountData } from "@/lib/server/account-ops";
import { exportAccountData } from "@/lib/server/export";
import { shoppingInputs } from "@/lib/domain/shopping";
import { joinFamily, leaveFamily, ensureInviteCode, findFamilyByCode, requestJoin, decideJoin, pendingRequests, myJoinRequest } from "@/lib/server/family-ops";
import { claimGuestPlans, ensureGuestFamily } from "@/lib/server/guest";
import { addDays, todayParis, weekStartFor } from "@/lib/domain/dates";
import { aggregateShopping } from "@/lib/domain/shopping";

import type { IngredientRow } from "@/lib/domain/recipe-draft";

const line = (name: string, quantity: number | null, unit: string | null, category = "pantry", contains: string[] = []): IngredientRow => ({
  name, quantity, unit: unit as IngredientRow["unit"], note: null, category: category as IngredientRow["category"], contains: contains as IngredientRow["contains"], optional: false,
});
const draft = (title: string, ingredients: IngredientRow[], extra: Record<string, unknown> = {}) => parseDraft(JSON.stringify({
  title, servings: 4, prepMinutes: 25, type: "dinner", cuisine: "Italian", freezerFriendly: false, batchFriendly: false, fridgeDays: null,
  sourceUrl: "", instructions: ["Cook."], ingredients, ...extra,
}));

async function ingredientId(name: string) {
  const [r] = await db.select({ id: S.ingredients.id }).from(S.ingredients).where(eq(S.ingredients.name, name));
  assert.ok(r, `missing seed ingredient ${name}`);
  return r.id;
}

async function main() {
  if (!/(\/\/|@)(localhost|127\.0\.0\.1)(:|\/|$)/.test(process.env.DATABASE_URL ?? "")) throw new Error("smoke test only runs against a local DATABASE_URL");
  await db.execute(sql`truncate recipe_slug_history, families, profiles, household_members, recipes, meal_plans, plan_entries, ratings, favourites, notifications, plan_approvals, plan_comments, pantry_staples, shopping_items, recipe_customisations, customisation_ingredients, recipe_ingredients, family_substitutes, api_tokens, recipe_shares, rate_events, recipe_reports, family_excluded_ingredients, family_routine_items cascade`);

  const [fam] = await db.insert(S.families).values({ name: "Test family", countryCode: "FR", weekStartDay: 6 }).returning();
  await db.insert(S.profiles).values([{ id: "user-alex", displayName: "Alex", familyId: fam.id }, { id: "user-sam", displayName: "Sam", familyId: fam.id }]);
  const members = await db.insert(S.householdMembers).values([
    { familyId: fam.id, name: "Alex", dietTags: [] }, { familyId: fam.id, name: "Sam", dietTags: [] },
    { familyId: fam.id, name: "Emma", dietTags: ["gluten-free"] }, { familyId: fam.id, name: "Kim", dietTags: [] },
  ]).returning();
  const emma = members.find((m) => m.name === "Emma")!;

  const pastaBake = draft("Pasta bake", [line("pasta", 400, "g", "pantry", ["gluten"]), line("tinned tomato", 1, "can"), line("parmesan", 50, "g", "dairy & eggs", ["dairy"]), line("onion", 1, "piece", "vegetables"), line("garlic", 2, "clove", "vegetables")], { freezerFriendly: true });
  const leekSoup = draft("Leek soup", [line("leek", 3, "piece", "vegetables"), line("potato", 500, "g", "vegetables"), line("butter", 20, "g", "dairy & eggs", ["dairy"]), line("stock cube", 1, "piece")], { type: "soup", cuisine: "French", prepMinutes: 25 });
  const ratatouille = draft("Ratatouille", [line("aubergine", 2, "piece", "vegetables"), line("courgette", 2, "piece", "vegetables"), line("tomato", 3, "piece", "vegetables"), line("pepper", 1, "piece", "vegetables"), line("onion", 1, "piece", "vegetables")], { cuisine: "French", prepMinutes: 45, type: "side" });

  const bake = await insertRecipe(pastaBake, fam.id, "user-alex", null, null);
  const soup = await insertRecipe(leekSoup, fam.id, "user-alex", null, null);
  await insertRecipe(ratatouille, fam.id, "user-alex", null, null);

  const near = draft("Pasta bake", [...pastaBake.ingredients, line("basil", 1, "bunch", "herbs")]);
  const matches = await findMatches(near);
  assert.ok(matches.some((m) => m.id === bake && m.shared === 5 && m.total === 6), "duplicate check should find the pasta bake");
  const variant = await insertRecipe(near, fam.id, "user-sam", bake, null);
  const [b1] = await db.select().from(S.recipes).where(eq(S.recipes.id, bake));
  const [v1] = await db.select().from(S.recipes).where(eq(S.recipes.id, variant));
  assert.ok(b1.variantGroupId && b1.variantGroupId === v1.variantGroupId, "variant shares a group");

  await saveFamilyVersion(bake, fam.id, "user-alex", [
    { ...line("pasta", 300, "g", "pantry", ["gluten"]) }, { ...line("tinned tomato", 1, "can") }, { ...line("parmesan", 50, "g", "dairy & eggs", ["dairy"]) }, { ...line("garlic", 2, "clove", "vegetables") },
  ], "less pasta");

  await db.insert(S.favourites).values([{ userId: "user-alex", recipeId: bake }, { userId: "user-sam", recipeId: bake }]);
  const stats = await recipeStats();
  assert.equal(stats.get(bake)?.favs, 2, "popular counts distinct accounts that favourited");
  assert.equal(stats.get(soup)?.favs, 0, "no favourites counts as zero");
  assert.ok((stats.get(bake)?.createdAt ?? 0) > 0, "creation time is there for the newest sort");

  const [plan] = await db.insert(S.mealPlans).values({ familyId: fam.id, weekStart: "2026-12-05", createdBy: "user-alex" }).returning();
  await db.insert(S.planEntries).values([{ planId: plan.id, recipeId: bake, kind: "batch", meals: 3 }, { planId: plan.id, recipeId: soup, kind: "fresh", meals: 1 }]);
  const fresh = await getFamily(fam.id);
  const cards = await loadRecipeCards({ familyId: fam.id, userId: "user-alex", countryCode: "FR", weekStart: "2026-12-05" });
  const pb = cards.find((c) => c.id === bake)!;
  assert.equal(pb.favCount, 2, "both members favourited");
  assert.equal(pb.ingredients.find((i) => i.name === "pasta")!.quantity, 300, "family version applied");
  assert.equal(pb.ingredients.some((i) => i.name === "onion"), false, "removed line gone for family");
  assert.ok(pb.ingredients.find((i) => i.name === "pasta")!.status === "changed");

  const [entry] = await db.select().from(S.planEntries).where(eq(S.planEntries.recipeId, bake));
  const before = pb.score;
  await setRating(entry.id, "user-sam", 1);
  const after = (await loadRecipeCards({ familyId: fam.id, userId: "user-alex", countryCode: "FR", weekStart: "2026-12-05" })).find((c) => c.id === bake)!;
  assert.equal(after.thumbsUp, 1);
  assert.ok(after.score > before, "thumbs up raises score");

  const p0 = (await getPlan(fam.id, "2026-12-05"))!;
  await sharePlan(p0, "user-alex", "Alex");
  assert.equal(await unreadCount("user-sam"), 1, "Sam notified of shared plan");
  assert.equal(await unreadCount("user-alex"), 0, "sharer not notified");
  const p1 = (await getPlan(fam.id, "2026-12-05"))!;
  await markPlanChanged(p1, "user-sam", "Sam");
  assert.equal(await unreadCount("user-alex"), 1, "Alex told about a change");
  await toggleApproval(p1, "user-sam");
  assert.deepEqual((await planApprovers(p1.id)).map((a) => a.name), ["Sam"]);
  await addComment(p1, "user-alex", "Alex", "Looks good");
  assert.equal((await listComments(p1.id)).length, 1);
  const notes = await listNotifications("user-sam");
  assert.ok(notes.some((n) => n.type === "plan_comment"));
  await markAllRead("user-sam");
  assert.equal(await unreadCount("user-sam"), 0);

  const baseEntries = await getPlanEntries(p1.id); // the shopping maths below uses these, not the random suggestions
  const addedBefore = (await getPlanEntries(p1.id)).reduce((n, e) => n + e.meals, 0);
  const added = await addSuggestions(p1, { userId: "user-alex", name: "Alex" }, fresh);
  const addedAfter = (await getPlanEntries(p1.id)).reduce((n, e) => n + e.meals, 0);
  assert.ok(added > 0 && addedAfter > addedBefore && addedAfter <= 6 + 3, `fill added meals (${addedBefore} → ${addedAfter})`);
  console.log(`fill: ${addedBefore} → ${addedAfter} meals`);

  const salt = await ingredientId("salt");
  await togglePantry(fam.id, salt);
  assert.equal((await getPantry(fam.id)).length, 1);
  await setSubstitute(fam.id, await ingredientId("potato"), "gluten-free", "quinoa");
  const subs = await loadSubstitutes(fam.id);
  assert.equal(subs.get(await ingredientId("potato"))!.get("gluten-free")!.name, "quinoa");

  const members2 = await getMembers(fam.id);
  const eating = members2.map((m) => ({ name: m.name, tags: m.dietTags }));
  const cardMap = new Map(cards.map((c) => [c.id, c]));
  const entries = baseEntries;
  const cardsNow = await loadRecipeCards({ familyId: fam.id, userId: "user-alex", countryCode: "FR", weekStart: "2026-12-05" });
  const cm = new Map(cardsNow.map((c) => [c.id, c]));
  void cardMap;
  const { inputs, unresolved } = shoppingInputs(entries, cm, eating, 0, loadedSubs(subs));
  const lines = aggregateShopping(inputs);
  const gf = lines.find((l) => l.name === "gluten-free pasta");
  assert.ok(gf, "gluten-free pasta line exists");
  assert.deepEqual(gf!.forNames, ["Emma"]);
  const pastaTotal = lines.filter((l) => l.name === "pasta" || l.name === "gluten-free pasta").reduce((n, l) => n + (l.quantity ?? 0), 0);
  assert.equal(pastaTotal, 900, "split keeps the total (family version: 300 g, 12 portions of 4 servings)");
  assert.equal(gf!.quantity, 225, "Emma's quarter is gluten-free");
  assert.equal(unresolved.length, 0, "every conflict has a substitute");
  void emma;

  const thisWeek = weekStartFor(todayParis(), 6);
  const pastWeek = addDays(thisWeek, -28);
  const futureWeek = addDays(thisWeek, 28);
  const [kimFam] = await db.insert(S.families).values({ name: "Kim's family", countryCode: "FR", weekStartDay: 6 }).returning();
  await db.insert(S.profiles).values({ id: "user-kim", displayName: "Kim", familyId: kimFam.id });
  const kimRecipe = await insertRecipe(draft("Kim's dal", [line("lentil", 200, "g"), line("onion", 1, "piece", "vegetables")]), kimFam.id, "user-kim", null, null);
  await db.insert(S.favourites).values({ userId: "user-kim", recipeId: bake });
  await db.insert(S.mealPlans).values([
    { familyId: kimFam.id, weekStart: pastWeek, createdBy: "user-kim" },
    { familyId: kimFam.id, weekStart: futureWeek, createdBy: "user-kim" },
  ]);
  const code = (await ensureInviteCode(fam.id)).code;
  assert.equal((await findFamilyByCode(code))!.id, fam.id, "invite code finds the family");
  assert.equal((await ensureInviteCode(fam.id)).code, code, "invite code is stable");

  const r1 = await joinFamily("user-kim", fam.id, false, 6);
  const [kimNow] = await db.select().from(S.profiles).where(eq(S.profiles.id, "user-kim"));
  assert.equal(kimNow.familyId, fam.id, "Kim is in the family");
  const [dal] = await db.select().from(S.recipes).where(eq(S.recipes.id, kimRecipe));
  assert.equal(dal.ownerFamilyId, fam.id, "Kim's recipe moved");
  const kimPlans = await db.select().from(S.mealPlans).where(eq(S.mealPlans.createdBy, "user-kim"));
  assert.equal(kimPlans.find((p) => p.weekStart === futureWeek)!.familyId, fam.id, "future plan moved");
  assert.equal(r1.plansKept, 1, "declined past plan stays out of the move");
  assert.equal(r1.familyDeleted, true, "empty old family is deleted with its history");
  assert.equal(kimPlans.find((p) => p.weekStart === pastWeek), undefined, "declined past plan deleted");
  assert.equal((await db.select().from(S.families).where(eq(S.families.id, kimFam.id))).length, 0);
  const favCards = await loadRecipeCards({ familyId: fam.id, userId: "user-alex", countryCode: "FR", weekStart: thisWeek });
  assert.equal(favCards.find((c) => c.id === bake)!.favCount, 3, "Kim's favourite counts for the family");

  const [maxFam] = await db.insert(S.families).values({ name: "Max's family", countryCode: "FR", weekStartDay: 6 }).returning();
  await db.insert(S.profiles).values({ id: "user-max", displayName: "Max", familyId: maxFam.id });
  await db.insert(S.mealPlans).values({ familyId: maxFam.id, weekStart: pastWeek, createdBy: "user-max" });
  await ensureInviteCode(fam.id);
  const r2 = await joinFamily("user-max", fam.id, true, 6);
  assert.equal(r2.plansMoved, 1, "past plan moved with history");
  assert.equal(r2.familyDeleted, true, "empty family deleted");
  assert.equal((await db.select().from(S.families).where(eq(S.families.id, maxFam.id))).length, 0);

  const leftId = await leaveFamily("user-max", "Max", fam.id);
  assert.notEqual(leftId, fam.id);

  const guestFamily = await ensureGuestFamily("guest-token-smoke");
  assert.equal(await ensureGuestFamily("guest-token-smoke"), guestFamily, "guest family is stable per token");
  await db.insert(S.mealPlans).values({ familyId: guestFamily, weekStart: "2027-01-02", createdBy: "guest:guest-token-smoke" });
  await claimGuestPlans("guest-token-smoke", "user-claim", fam.id);
  const claimed = await db.select().from(S.mealPlans).where(eq(S.mealPlans.weekStart, "2027-01-02"));
  assert.equal(claimed[0].familyId, fam.id, "guest plan moves into the account family");
  assert.equal(claimed[0].createdBy, "user-claim");
  assert.equal((await db.select().from(S.families).where(eq(S.families.id, guestFamily))).length, 0, "empty guest family removed");

  // --- personal substitutes: one family's choice never changes another's, nor the shared list
  const [famB] = await db.insert(S.families).values({ name: "B family", countryCode: "FR", weekStartDay: 6 }).returning();
  const sharedBefore = (await db.select().from(S.ingredientSubstitutes)).length;
  await setSubstitute(famB.id, await ingredientId("potato"), "gluten-free", "cassava");
  assert.equal((await loadSubstitutes(famB.id)).get(await ingredientId("potato"))!.get("gluten-free")!.name, "cassava", "B sees its own swap");
  assert.equal((await loadSubstitutes(fam.id)).get(await ingredientId("potato"))!.get("gluten-free")!.name, "quinoa", "A keeps its own swap");
  assert.equal((await db.select().from(S.ingredientSubstitutes)).length, sharedBefore, "shared substitutes untouched");

  // --- "Our version": parent row first, empty version removes both, joining carries the lines over
  const bakeLines = [line("pasta", 400, "g", "pantry", ["gluten"]), line("tinned tomato", 1, "can"), line("parmesan", 50, "g", "dairy & eggs", ["dairy"]), line("onion", 1, "piece", "vegetables"), line("garlic", 2, "clove", "vegetables")];
  await saveFamilyVersion(bake, famB.id, "user-b", [{ ...bakeLines[0], quantity: 300 }, ...bakeLines.slice(1)], "less pasta");
  assert.equal((await db.select().from(S.customisationIngredients).where(eq(S.customisationIngredients.familyId, famB.id))).length, 1, "one changed line stored");
  await saveFamilyVersion(bake, famB.id, "user-b", bakeLines, null);
  assert.equal((await db.select().from(S.recipeCustomisations).where(eq(S.recipeCustomisations.familyId, famB.id))).length, 0, "version with no change and no note is removed");
  await saveFamilyVersion(bake, famB.id, "user-bee", [{ ...bakeLines[0], quantity: 250 }, ...bakeLines.slice(1)], null);
  await db.insert(S.profiles).values({ id: "user-bee", displayName: "Bee", familyId: famB.id });
  assert.ok((await ensureInviteCode(fam.id)).code);
  // Joining needs a member's OK; a code works once and lasts 3 days.
  const beeCode = (await ensureInviteCode(fam.id)).code;
  assert.equal((await requestJoin("user-bee", "Bee", beeCode, false))?.id, fam.id, "entering a code files a request");
  assert.equal((await db.select().from(S.profiles).where(eq(S.profiles.id, "user-bee")))[0].familyId, famB.id, "nothing moves before acceptance");
  assert.equal(await findFamilyByCode(beeCode), null, "the code is spent");
  assert.equal(await requestJoin("user-nobody", "Nobody", beeCode, false), null, "a spent code cannot be reused");
  assert.equal((await pendingRequests(fam.id)).length, 1, "the family sees the request");
  assert.equal((await myJoinRequest("user-bee"))?.familyId, fam.id, "the requester sees it too");
  assert.equal(await decideJoin("user-bee", famB.id, "Outsider", true), false, "another family cannot decide");
  assert.equal(await decideJoin("user-bee", fam.id, "Alex", false), true, "a member can decline");
  assert.equal((await db.select().from(S.profiles).where(eq(S.profiles.id, "user-bee")))[0].familyId, famB.id, "declined: still in the old family");
  assert.ok((await listNotifications("user-bee")).some((n) => n.type === "join_declined"), "the requester is told");
  const beeCode2 = (await ensureInviteCode(fam.id)).code;
  assert.notEqual(beeCode2, beeCode, "a new code appears after one is spent");
  await db.update(S.families).set({ inviteCreatedAt: new Date(Date.now() - 4 * 86_400_000) }).where(eq(S.families.id, fam.id));
  assert.equal(await findFamilyByCode(beeCode2), null, "a code expires after 3 days");
  assert.equal(await requestJoin("user-bee", "Bee", beeCode2, false), null, "an expired code files nothing");
  const beeCode3 = (await ensureInviteCode(fam.id)).code;
  await requestJoin("user-bee", "Bee", beeCode3, false);
  assert.equal(await decideJoin("user-bee", fam.id, "Alex", true), true, "a member can accept");
  assert.equal((await db.select().from(S.profiles).where(eq(S.profiles.id, "user-bee")))[0].familyId, fam.id, "accepted: now in the family");
  assert.equal((await db.select().from(S.customisationIngredients).where(eq(S.customisationIngredients.familyId, fam.id))).filter((r) => r.recipeId === bake).length >= 1, true, "customisation lines followed the move");

  // --- notifications: a burst of edits is one unread notification
  const burstPlan = (await db.insert(S.mealPlans).values({ familyId: fam.id, weekStart: "2027-02-06", createdBy: "user-alex", status: "shared" }).returning())[0];
  for (let i = 0; i < 3; i++) await markPlanChanged(burstPlan, "user-alex", "Alex");
  const unreadChanged = (await listNotifications("user-sam")).filter((n) => n.type === "plan_changed" && !n.readAt && (n.payload as { planId?: string }).planId === burstPlan.id);
  assert.equal(unreadChanged.length, 1, "three edits, one notification");

  // --- API tokens act as their owner and can be revoked
  const token = await createToken("user-alex", "smoke");
  const asRequest = (t: string) => new Request("http://x/api", { headers: { authorization: `Bearer ${t}` } });
  assert.equal((await authenticate(asRequest(token)))?.userId, "user-alex");
  assert.equal(await authenticate(asRequest(`${token}x`)), null, "wrong token");
  assert.equal(await authenticate(new Request("http://x/api")), null, "no token");
  const [row] = await db.select().from(S.apiTokens);
  assert.notEqual(row.tokenHash, token, "only a hash is stored");
  await revokeToken("user-alex", row.id);
  assert.equal(await authenticate(asRequest(token)), null, "revoked token");

  // --- rate limit window
  assert.deepEqual([await allow("smoke", 2, 60), await allow("smoke", 2, 60), await allow("smoke", 2, 60)], [true, true, false]);

  // --- rewards count only complete recipes, and duplicate check sees the library
  assert.equal(await contributionCount("user-alex"), 0, "one-step recipes do not count");
  await insertRecipe(draft("Rewarded stew", [line("lentil", 200, "g"), line("carrot", 2, "piece", "vegetables"), line("onion", 1, "piece", "vegetables")], { instructions: ["Soften the onion in a pan.", "Add lentils and simmer."] }), fam.id, "user-alex", null, "AX");
  assert.equal(await contributionCount("user-alex"), 1);
  assert.equal((await contributionCounts(["user-alex", "user-sam"])).get("user-alex"), 1);
  const dup = await findMatches(draft("Pasta bake", bakeLines));
  assert.equal(dup[0]?.id, bake, "identical recipe is flagged as a duplicate");

  // --- reports: three different people hide a recipe, the owner is told, nobody can report their own
  const [famC] = await db.insert(S.families).values({ name: "C family", countryCode: "FR", weekStartDay: 6 }).returning();
  const dubious = await insertRecipe(draft("Dubious casserole", [line("lentil", 100, "g"), line("carrot", 1, "piece", "vegetables"), line("onion", 1, "piece", "vegetables")], { instructions: ["Cook it for a while.", "Serve."] }), famC.id, "user-b", null, "B");
  const rep = (userId: string, familyId: string) => fileReport(dubious, { userId, familyId }, "spam", null);
  assert.deepEqual(await rep("user-b", famC.id), { ok: false, error: "That one is yours. Edit or delete it instead." });
  assert.deepEqual(await rep("user-alex", fam.id), { ok: true, hidden: false });
  assert.deepEqual(await rep("user-alex", fam.id), { ok: true, hidden: false }, "the same person twice is still one report");
  assert.deepEqual(await rep("user-sam", fam.id), { ok: true, hidden: false });
  assert.deepEqual(await rep("user-kim", fam.id), { ok: true, hidden: true }, "third distinct report hides it");
  const libAfter = await loadRecipeCards({ familyId: fam.id, userId: "user-alex", countryCode: "FR", weekStart: thisWeek });
  assert.equal(libAfter.some((c) => c.id === dubious), false, "hidden recipe leaves the library");
  assert.ok((await listNotifications("user-b")).some((n) => n.type === "recipe_hidden"), "owner is told");
  assert.equal((await fileReport(dubious, { userId: "user-sam", familyId: fam.id }, "spam", null)).ok, false, "a hidden recipe cannot be reported again");

  // --- saved links: private to the owner family, never in the library, search or duplicate check
  const linkId = await insertLinkRecipe({ title: "Secret reel noodles", url: "https://www.tiktok.com/@x/video/1", note: "start at 0:40" }, famC.id, "user-b");
  const ownCards = await loadRecipeCards({ familyId: famC.id, userId: "user-b", countryCode: "FR", weekStart: thisWeek });
  const own = ownCards.find((c) => c.id === linkId);
  assert.ok(own && own.linkOnly && own.linkHost === "TikTok" && own.note === "start at 0:40", "owner sees the saved link");
  const otherCards = await loadRecipeCards({ familyId: fam.id, userId: "user-alex", countryCode: "FR", weekStart: thisWeek });
  assert.equal(otherCards.some((c) => c.id === linkId), false, "other families never see it");
  assert.equal((await findMatches(draft("Secret reel noodles", [line("noodles", 200, "g"), line("soy sauce", 2, "tbsp"), line("garlic", 2, "clove", "vegetables")]))).some((m) => m.id === linkId), false, "private titles do not leak through the duplicate check");
  assert.equal(await contributionCount("user-b"), 0, "a saved link is not a shared recipe (and the reported one is hidden)");

  // --- household: leave-out ingredients, weekly routine items, evenings and the fish rule through the plan API
  const garlic = await ingredientId("garlic");
  await db.insert(S.familyExcluded).values({ familyId: fam.id, ingredientId: garlic });
  const leftCards = await loadRecipeCards({ familyId: fam.id, userId: "user-alex", countryCode: "FR", weekStart: thisWeek });
  const bakeCard = leftCards.find((c) => c.id === bake)!;
  assert.equal(bakeCard.ingredients.some((i) => i.name === "garlic"), false, "garlic is left out for this family");
  assert.ok(bakeCard.leftOut.includes("garlic"), "and the recipe says so");
  assert.ok(otherCards.find((c) => c.id === bake)?.ingredients.some((i) => i.name === "garlic") ?? true, "other families still see it");
  await db.delete(S.familyExcluded).where(eq(S.familyExcluded.familyId, fam.id));

  const [routine] = await db.insert(S.familyRoutineItems).values({ familyId: fam.id, label: "Skyr", amount: "7 pots", category: "dairy & eggs" }).returning();
  await getShoppingItems(p1.id, fam.id);
  const again = await getShoppingItems(p1.id, fam.id);
  assert.equal(again.filter((i) => i.routineItemId === routine.id).length, 1, "a weekly item appears once per plan, however often the list loads");
  assert.equal(again.find((i) => i.routineItemId === routine.id)!.label, "Skyr (7 pots)");

  const viewerA = { userId: "user-alex", familyId: fam.id, name: "Alex", tokenId: "t" };
  const week = "2026-12-19";
  const first = await addPlanEntry(viewerA, week, { recipeId: bake, kind: "batch", days: [0, 1, 2] });
  assert.equal(first.status, 201);
  const firstBody = await first.json();
  assert.equal(firstBody.meals, 3, "the meals follow the evenings chosen");
  assert.equal((await addPlanEntry(viewerA, week, { recipeId: bake, kind: "batch" })).status, 409, "a dish is only planned once a week");
  assert.equal((await addPlanEntry(viewerA, week, { recipeId: bake, kind: "other" })).status, 422);
  const salmon = await insertRecipe(draft("Lemon salmon", [line("salmon fillet", 400, "g", "fish & seafood", ["fish"]), line("lemon", 1, "piece", "fruit"), line("butter", 20, "g", "dairy & eggs", ["dairy"])], { instructions: ["Heat the pan.", "Cook the salmon."] }), fam.id, "user-alex", null, null);
  const fishRes = await addPlanEntry(viewerA, week, { recipeId: salmon, kind: "batch" });
  const fishBody = await fishRes.json();
  assert.equal(fishBody.kind, "fresh", "fish is never a batch dish");
  assert.match(fishBody.note, /cooked on the day/);
  const planNow = await readPlan(viewerA, week);
  assert.equal((await planNow.json()).entries.length, 2);
  assert.equal((await removePlanEntry(viewerA, week, firstBody.id)).status, 200);
  assert.equal((await removePlanEntry({ ...viewerA, familyId: famC.id }, week, fishBody.id)).status, 404, "another family cannot remove it");

  // --- settings through the AI API, and the fish rule as a setting
  const patched = await patchHousehold(viewerA, {
    rules: { fishOnTheDay: false, mealTarget: 9 }, kitchen: { burners: 5, extras: ["oven", "cookeo"] },
    members: { add: [{ name: "Little one", portion: 0.5 }] }, leaveOut: { add: ["garlic", "zzz not an ingredient"] }, pantry: { add: ["salt"] },
    routine: { add: [{ label: "Bananas", amount: "10", category: "fruit" }] },
  });
  assert.equal(patched.status, 200);
  const set = await patched.json();
  assert.equal(set.household.burners, 5);
  assert.deepEqual(set.household.extras, ["oven", "cookeo"]);
  assert.equal(set.household.fishOnTheDay, false);
  assert.equal(set.household.mealTarget, 9);
  assert.ok(set.household.members.some((m: { name: string; portion: number }) => m.name === "Little one" && m.portion === 0.5));
  assert.deepEqual(set.household.leaveOut, ["garlic"]);
  assert.deepEqual(set.skipped.map((s: { what: string }) => s.what), ['leave out "zzz not an ingredient"']);
  assert.ok(set.household.pantry.includes("salt") && set.household.routine.some((r: { label: string }) => r.label === "Bananas"));
  const fishOff = await addPlanEntry(viewerA, "2026-12-26", { recipeId: salmon, kind: "batch" });
  assert.equal((await fishOff.json()).kind, "batch", "with the fish rule off, fish may be a batch dish");
  const fishCards = await loadRecipeCards({ familyId: fam.id, userId: "user-alex", countryCode: "FR", weekStart: thisWeek });
  assert.equal(fishCards.find((c) => c.id === salmon)!.fish, false);
  assert.equal((await patchHousehold(viewerA, { kitchen: { burners: 99 } })).status, 422, "out-of-range settings are refused");
  assert.equal((await patchHousehold(viewerA, { members: { update: [{ id: "00000000-0000-4000-8000-000000000000", name: "x" }] } }).then((r) => r.json())).skipped.length, 1, "members of other families are never touched");
  await patchHousehold(viewerA, { rules: { fishOnTheDay: true, mealTarget: null }, leaveOut: { remove: ["garlic"] } });
  assert.equal((await loadHousehold(fam.id)).fishOnTheDay, true);

  // Authorization: another family can never reach this family's entries or shopping items.
  const [someEntry] = await db.select().from(S.planEntries).limit(1);
  await ownedEntry(someEntry.id, (await db.select().from(S.mealPlans).where(eq(S.mealPlans.id, someEntry.planId)))[0].familyId);
  await assert.rejects(() => ownedEntry(someEntry.id, kimFam.id), /Not found/);
  await assert.rejects(() => ownedEntry("not-a-uuid", kimFam.id));
  console.log("ownership: other families are refused");

  // Full data download: family, household, plans, recipes; never token hashes.
  const dump = await exportAccountData("user-alex", fam.id);
  assert.ok(dump.mealPlans.length > 0 && dump.recipes.length > 0 && dump.family?.name, "export holds plans, recipes and the family");
  assert.ok(dump.mealPlans.some((p) => p.dishes.length > 0 && typeof p.dishes[0].recipe === "string"), "plan dishes are named");
  assert.ok(!JSON.stringify(dump).includes("tokenHash") && !JSON.stringify(dump).includes("token_hash"), "no token hashes in the export");
  console.log("export: full data download works");

  // Account deletion: saved links go with the family, shared recipes lose the credit and the account link.
  const [famD] = await db.insert(S.families).values({ name: "D family", countryCode: "FR", weekStartDay: 6 }).returning();
  await db.insert(S.profiles).values({ id: "user-del", displayName: "Del Eted", familyId: famD.id });
  const delLink = await insertLinkRecipe({ title: "Delete me reel", url: "https://www.tiktok.com/@x/video/2", note: null }, famD.id, "user-del");
  const delShared = await insertRecipe(draft("Delete me stew", [line("lentil", 100, "g"), line("carrot", 1, "piece", "vegetables"), line("leek", 1, "piece", "vegetables")], { instructions: ["Cook it for a while.", "Serve."] }), famD.id, "user-del", null, "Del Eted");
  await deleteAccountData("user-del", famD.id);
  assert.equal((await db.select().from(S.recipes).where(eq(S.recipes.id, delLink))).length, 0, "saved links are deleted with the account");
  const [kept] = await db.select().from(S.recipes).where(eq(S.recipes.id, delShared));
  assert.ok(kept && kept.credit === null && kept.createdBy === "deleted", "shared recipes stay, anonymised");
  console.log("account deletion: private links gone, shared recipes anonymised");

  // --- limits and housekeeping (regression tests for the launch audit)
  // Parallel requests cannot all slip under a rate limit, and one call can use several slots.
  const race = await Promise.all(Array.from({ length: 6 }, () => allow("race", 2, 60)));
  assert.equal(race.filter(Boolean).length, 2, "the rate limit holds under parallel requests");
  assert.deepEqual([await allow("cost", 3, 60, 2), await allow("cost", 3, 60, 2), await allow("cost", 3, 60, 1)], [true, false, true], "cost uses several slots at once");

  // Nobody can flood the shared ingredient list: too many new names in one save is refused and nothing is written.
  const ingredientsBefore = (await db.select().from(S.ingredients)).length;
  const junk = Array.from({ length: 26 }, (_, i) => line(`junkingredient${i}`, 1, "g"));
  await assert.rejects(() => insertRecipe(draft("Junk drawer", junk), fam.id, "user-spam", null, null, newIngredientGuard("user-spam")), /new to us/);
  assert.equal((await db.select().from(S.ingredients)).length, ingredientsBefore, "a refused save leaves no ingredients behind");
  assert.equal((await db.select().from(S.recipes).where(eq(S.recipes.title, "Junk drawer"))).length, 0);

  // A plan holds 30 meals and no more.
  const limitWeek = addDays(weekStartFor(todayParis(), 6), 210);
  const limitPlan = await ensurePlan(fam.id, "user-alex", limitWeek);
  const someRecipe = (await db.select({ id: S.recipes.id }).from(S.recipes).limit(1))[0].id;
  await db.insert(S.planEntries).values([{ planId: limitPlan.id, recipeId: someRecipe, kind: "batch", meals: 20 }, { planId: limitPlan.id, recipeId: someRecipe, kind: "fresh", meals: 9 }]);
  assert.equal(await planMeals(limitPlan.id), 29);
  await assertRoom(limitPlan.id, 1);
  await assert.rejects(() => assertRoom(limitPlan.id, 2), /30 meals/);

  // Shopping rows older than the previous week are pruned; the working and previous weeks keep theirs.
  const today = todayParis();
  const oldPlan = await ensurePlan(fam.id, "user-alex", weekStartFor(addDays(today, -35), 6));
  const prevPlan = await ensurePlan(fam.id, "user-alex", weekStartFor(addDays(today, -7), 6));
  await db.insert(S.shoppingItems).values([{ planId: oldPlan.id, label: "old", category: "other", isManual: true }, { planId: prevPlan.id, label: "recent", category: "other", isManual: true }, { planId: limitPlan.id, label: "ahead", category: "other", isManual: true }]);
  await pruneOldShopping(today);
  assert.equal((await db.select().from(S.shoppingItems).where(eq(S.shoppingItems.planId, oldPlan.id))).length, 0, "old shopping rows are removed");
  assert.equal((await db.select().from(S.shoppingItems).where(eq(S.shoppingItems.planId, prevPlan.id))).length, 1, "last week keeps its list");
  assert.equal((await db.select().from(S.shoppingItems).where(eq(S.shoppingItems.planId, limitPlan.id))).length, 1, "future weeks keep their list");

  // Home, Plan and Shopping agree on which week is "the" plan: next week once it has dishes (or when this week is empty).
  const [famW] = await db.insert(S.families).values({ name: "W family", countryCode: "FR", weekStartDay: 6 }).returning();
  const wkNow = weekStartFor(today, 6);
  assert.equal(await workingWeek(famW.id, 6), addDays(wkNow, 7), "empty family plans ahead");
  const wCurrent = await ensurePlan(famW.id, "user-w", wkNow);
  await db.insert(S.planEntries).values({ planId: wCurrent.id, recipeId: someRecipe, kind: "fresh", meals: 1 });
  assert.equal(await workingWeek(famW.id, 6), wkNow, "only this week has dishes: stay on this week");
  const wNext = await ensurePlan(famW.id, "user-w", addDays(wkNow, 7));
  await db.insert(S.planEntries).values({ planId: wNext.id, recipeId: someRecipe, kind: "fresh", meals: 1 });
  assert.equal(await workingWeek(famW.id, 6), addDays(wkNow, 7), "next week has dishes: that is the plan being worked on");

  // The split library cache still returns every recipe and every ingredient line.
  const lib = await cachedLibrary();
  const [{ n: lineCount }] = await db.execute(sql`select count(*)::int as n from recipe_ingredients`).then((r) => r.rows as { n: number }[]);
  assert.equal(lib.base.length, lineCount, "all ingredient lines come back across the slices");
  assert.ok(lib.rs.length > 0);
  console.log("limits: rate limit, ingredient guard, plan size, shopping pruning, working week, split cache");

  // Readable addresses: unique, a link recipe has none, a rename keeps the old address working, the backfill fills gaps and can run twice.
  const bakeSlug = (await db.select().from(S.recipes).where(eq(S.recipes.id, bake)))[0].slug;
  assert.equal(bakeSlug, "pasta-bake", "slug from the title");
  const variantSlug = (await db.select().from(S.recipes).where(eq(S.recipes.id, variant)))[0].slug;
  assert.equal(variantSlug, "pasta-bake-2", "same title gets a numbered address");
  assert.equal((await resolveRecipe("pasta-bake"))?.id, bake, "slug resolves");
  assert.equal((await resolveRecipe(bake))?.slug, "pasta-bake", "id resolves to its slug");
  assert.equal(await resolveRecipe("no-such-recipe"), null);
  const linkR = await insertLinkRecipe({ title: "Pasta bake reel", url: "https://example.com/r", note: null }, fam.id, "user-alex");
  assert.equal((await resolveRecipe(linkR))?.slug, null, "saved links keep no slug");
  await updateRecipe(bake, draft("Cheesy pasta bake", pastaBake.ingredients));
  assert.equal((await resolveRecipe(bake))?.slug, "cheesy-pasta-bake", "a new title gets a new address");
  assert.equal((await resolveRecipe("pasta-bake"))?.id, bake, "the old address still finds it");
  assert.equal((await resolveRecipe("pasta-bake"))?.slug, "cheesy-pasta-bake", "and tells where it lives now");
  await db.update(S.recipes).set({ slug: null }).where(eq(S.recipes.id, soup));
  assert.ok((await backfillSlugs()) >= 1, "backfill fills missing slugs");
  assert.equal((await resolveRecipe(soup))?.slug, "leek-soup");
  assert.equal(await backfillSlugs(), 0, "backfill is repeatable");
  console.log("slugs: unique, link recipes none, rename redirects, backfill");

  // Sharing my recipes: a 7-day view link, one per person; the receiver copies "Our version"s one by one and never overwrites.
  const [famR] = await db.insert(S.families).values({ name: "Receiver family", countryCode: "FR", weekStartDay: 6 }).returning();
  await db.insert(S.profiles).values({ id: "user-rita", displayName: "Rita", familyId: famR.id });
  const shareLinkId = await insertLinkRecipe({ title: "Great video", url: "https://example.com/v", note: null }, fam.id, "user-alex");
  const tok = await createShare("user-alex", fam.id);
  const s1 = await findShare(tok);
  assert.ok(s1 && s1.userId === "user-alex", "link resolves");
  const seen = await sharedBy(s1);
  assert.ok(seen.recipes.some((r) => r.id === bake) && seen.versions.some((v) => v.id === bake), "shows my recipes and our versions");
  assert.ok(!seen.recipes.some((r) => r.id === shareLinkId), "saved links never show");
  await assert.rejects(copyVersion(tok, bake, fam.id, "user-sam"), /already your family/, "own family cannot copy");
  await assert.rejects(copyVersion(tok, soup, famR.id, "user-rita"), /Not found/, "only versions that exist");
  await copyVersion(tok, bake, famR.id, "user-rita");
  const got = await db.select().from(S.customisationIngredients).where(and(eq(S.customisationIngredients.recipeId, bake), eq(S.customisationIngredients.familyId, famR.id)));
  const orig = await db.select().from(S.customisationIngredients).where(and(eq(S.customisationIngredients.recipeId, bake), eq(S.customisationIngredients.familyId, fam.id)));
  assert.equal(got.length, orig.length, "version copied line by line");
  await assert.rejects(copyVersion(tok, bake, famR.id, "user-rita"), /already have your own/, "never overwrites");
  const rita = { userId: "user-rita", familyId: famR.id, name: "Rita" };
  await noteShareActivity(tok, rita, "copy");
  await db.insert(S.favourites).values({ userId: "user-rita", recipeId: bake });
  await noteShareActivity(tok, rita, "fav");
  await noteShareActivity(tok, { userId: "user-sam", familyId: fam.id, name: "Sam" }, "fav"); // own family: no notification
  const acts = await db.select().from(S.notifications).where(and(eq(S.notifications.userId, "user-alex"), eq(S.notifications.type, "share_activity")));
  assert.equal(acts.length, 1, "one notification per visitor, updated in place");
  assert.deepEqual({ favs: (acts[0].payload as { favs: number }).favs, copies: (acts[0].payload as { copies: number }).copies }, { favs: 1, copies: 1 });
  const tok2 = await createShare("user-alex", fam.id);
  assert.equal(await findShare(tok), null, "a new link replaces the old one");
  await db.update(S.recipeShares).set({ expiresAt: new Date(Date.now() - 1000) });
  assert.equal(await findShare(tok2), null, "expired link");
  assert.equal(await findShare("x".repeat(43)), null, "unknown token");
  console.log("shares: view link, copy our version, no overwrite, replace, expiry, activity notification");

  console.log("SMOKE OK");
  process.exit(0);
}

function loadedSubs(m: Awaited<ReturnType<typeof loadSubstitutes>>) {
  return m;
}

main().catch((e) => {
  console.error("SMOKE FAILED", e);
  process.exit(1);
});
