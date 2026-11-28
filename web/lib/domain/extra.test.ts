import { test } from "node:test";
import assert from "node:assert/strict";
import { dietShort } from "@/lib/domain/lists";
import { pickSlug, recipeHref, slugFits, slugify } from "@/lib/domain/slug";
import { sortRecipes } from "@/lib/domain/recipe-sort";
import { addDays, isIsoDay, monthOf, weekStartFor } from "@/lib/domain/dates";
import { isPublicHttpUrl, parseUrl } from "@/lib/domain/url-guard";
import { matchCandidates, identicalMatchId } from "@/lib/domain/duplicates";
import { parseIsoMinutes, importFromHtml } from "@/lib/domain/recipe-import";
import { parseLine, nameCandidates } from "@/lib/domain/ingredient-line";
import { joinMoves, inviteCodeFrom, INVITE_CHARS } from "@/lib/domain/family";
import { collapseVariants, pickerSections, toFillCand } from "@/lib/domain/plan";
import { buildRecipeCards, tracksSeason, type RecipeCard } from "@/lib/domain/cards";
import { aggregateShopping } from "@/lib/domain/shopping";
import { fillPlan, overlapBonus, pickDessert, similar, type FillCand } from "@/lib/domain/fill";
import { guarded, UserError } from "@/lib/domain/action-result";
import { z } from "zod";
import { recipeScore } from "@/lib/domain/scoring";
import { inferContains, isFreshFish } from "@/lib/domain/allergens";
import { estimateProtein, gramsOf, inferProtein } from "@/lib/domain/protein";
import { buildEvenings, cookOffset, fishNote, unassignedMeals } from "@/lib/domain/week";
import { clock, scheduleSession } from "@/lib/domain/session";
import { householdProfileMarkdown } from "@/lib/domain/profile";
import { splitByDiet, totalPortions } from "@/lib/domain/diet";
import { groupByPerson, shoppingInputs } from "@/lib/domain/shopping";
import { parseCaption } from "@/lib/domain/caption-import";
import { linkLabel } from "@/lib/domain/links";
import { ingredientRowSchema } from "@/lib/domain/recipe-draft";

test("dates: impossible days are rejected, weeks start where the family says", () => {
  assert.equal(isIsoDay("2026-02-30"), false);
  assert.equal(isIsoDay("2026-13-01"), false);
  assert.equal(isIsoDay("2026-2-3"), false);
  assert.equal(isIsoDay("2028-02-29"), true, "leap day");
  assert.equal(weekStartFor("2026-11-24", 6), "2026-11-21", "Saturday start");
  assert.equal(weekStartFor("2026-11-21", 6), "2026-11-21", "a start day maps to itself");
  assert.equal(weekStartFor("2026-11-24", 1), "2026-11-23", "Monday start");
  assert.equal(addDays("2026-12-30", 5), "2027-01-04");
  assert.equal(monthOf("2026-12-31"), 12);
});

test("url guard: only public web addresses on the normal ports", () => {
  const ok = (u: string) => isPublicHttpUrl(parseUrl(u)!);
  assert.equal(ok("https://example.com/recipe"), true);
  assert.equal(ok("http://example.com/x"), true);
  for (const bad of ["ftp://example.com", "https://localhost/x", "http://127.0.0.1/x", "http://10.0.0.5/", "http://192.168.1.1/", "http://169.254.169.254/latest", "http://[::1]/", "https://example.com:8080/", "https://user:pw@example.com/", "http://foo.internal/", "http://printer.local/", "http://2130706433/"]) {
    assert.equal(ok(bad), false, bad);
  }
  assert.equal(parseUrl("not a url"), null);
});

test("duplicate check: title or ingredient overlap flags, differences are listed", () => {
  const keys = new Set(["a", "b", "c", "d", "e"]);
  const names = new Map([["a", "pasta"], ["b", "tomato"], ["c", "onion"], ["d", "garlic"], ["e", "basil"]]);
  const lines = ["a", "b", "c", "d", "x"].map((i) => ({ recipeId: "r1", ingredientId: i, name: i === "x" ? "olive" : names.get(i)! }));
  const [m] = matchCandidates(keys, names, [{ id: "r1", title: "Pasta bake", titleSim: 0.2 }], lines);
  assert.equal(m.ratio, 0.8);
  assert.deepEqual(m.onlyInDraft, ["basil"]);
  assert.deepEqual(m.onlyInBase, ["olive"]);
  assert.equal(matchCandidates(keys, names, [{ id: "r2", title: "Cake", titleSim: 0.1 }], [{ recipeId: "r2", ingredientId: "z", name: "flour" }]).length, 0);
  assert.equal(identicalMatchId(matchCandidates(keys, names, [{ id: "r3", title: "Same", titleSim: 1 }], [...keys].map((i) => ({ recipeId: "r3", ingredientId: i, name: names.get(i)! })))), "r3");
});

test("recipe import: ISO durations, graph nodes, missing fields", () => {
  assert.equal(parseIsoMinutes("PT1H30M"), 90);
  assert.equal(parseIsoMinutes("P1DT2H"), 1560);
  assert.equal(parseIsoMinutes("nonsense"), 0);
  const html = `<script type="application/ld+json">{"@graph":[{"@type":"WebSite"},{"@type":["Recipe","Thing"],"name":" Soup ","recipeYield":["6 servings"],"totalTime":"PT45M","recipeIngredient":["2 leeks"],"recipeInstructions":[{"@type":"HowToSection","itemListElement":[{"text":"Chop."},{"text":"Simmer."}]}]}]}</script>`;
  const r = importFromHtml(html)!;
  assert.equal(r.title, "Soup");
  assert.equal(r.servings, 6);
  assert.equal(r.prepMinutes, 45);
  assert.deepEqual(r.instructions, ["Chop.", "Simmer."]);
  assert.equal(importFromHtml("<html>no data</html>"), null);
  assert.equal(importFromHtml(`<script type="application/ld+json">{broken</script>`), null);
});

test("ingredient lines: fractions, 'x', 'of', commas, plural names", () => {
  assert.deepEqual(parseLine("½ tsp salt"), { quantity: 0.5, unit: "tsp", name: "salt", note: null });
  assert.deepEqual(parseLine("2 x tins tomatoes"), { quantity: 2, unit: "piece", name: "tins tomatoes", note: null });
  assert.deepEqual(parseLine("1,5 l milk"), { quantity: 1.5, unit: "l", name: "milk", note: null });
  assert.deepEqual(parseLine("salt and pepper"), { quantity: null, unit: null, name: "salt and pepper", note: null });
  assert.equal(parseLine("   "), null);
  assert.deepEqual(parseLine("400g carrots"), { quantity: 400, unit: "g", name: "carrots", note: null }, "attached unit");
  assert.deepEqual(parseLine("200ml double cream"), { quantity: 200, unit: "ml", name: "double cream", note: null });
  assert.deepEqual(parseLine("1 1/2 cups flour"), { quantity: 360, unit: "ml", name: "flour", note: null }, "mixed fraction, cups converted");
  assert.deepEqual(parseLine("1½ tbsp honey"), { quantity: 1.5, unit: "tbsp", name: "honey", note: null }, "attached fraction");
  assert.deepEqual(parseLine("2 tablespoons olive oil"), { quantity: 2, unit: "tbsp", name: "olive oil", note: null });
  assert.deepEqual(parseLine("8 oz butter"), { quantity: 224, unit: "g", name: "butter", note: null });
  assert.deepEqual(parseLine("1 lb mince, browned"), { quantity: 454, unit: "g", name: "mince", note: "browned" });
  assert.ok(nameCandidates("Tomatoes").includes("tomato"));
});

test("invite codes use the readable alphabet only; joining moves what belongs to the joiner", () => {
  const code = inviteCodeFrom(new Uint8Array(8).map((_, i) => i * 31));
  assert.equal(code.length, 8);
  assert.ok([...code].every((c) => INVITE_CHARS.includes(c)));
  const base = { userId: "me", thisWeek: "2026-11-21", recipes: [{ id: "r1", createdBy: "me" }, { id: "r2", createdBy: "other" }], customisations: [{ recipeId: "r1", updatedBy: "me" }, { recipeId: "r3", updatedBy: "other" }], customisedInTarget: new Set(["r1"]), plans: [{ id: "p1", weekStart: "2026-11-14", createdBy: "me" }, { id: "p2", weekStart: "2026-11-28", createdBy: "me" }, { id: "p3", weekStart: "2026-11-28", createdBy: "other" }], targetWeeks: new Set<string>() };
  const shared = joinMoves({ ...base, alone: false, bringHistory: false });
  assert.deepEqual(shared.recipeIds, ["r1"], "only my recipes when others stay behind");
  assert.deepEqual(shared.customisationsDrop, ["r1"], "target already has its own version");
  assert.deepEqual(shared.planIds, ["p2"], "past plan stays unless asked, others' plans stay");
  const alone = joinMoves({ ...base, alone: true, bringHistory: true });
  assert.deepEqual(alone.recipeIds.sort(), ["r1", "r2"]);
  assert.deepEqual(alone.planIds.sort(), ["p1", "p2", "p3"]);
  const clash = joinMoves({ ...base, alone: true, bringHistory: true, targetWeeks: new Set(["2026-11-28"]) });
  assert.deepEqual(clash.planIds, ["p1"], "a week the target already has is never overwritten");
});

const card = (id: string, extra: Partial<RecipeCard> = {}) => ({
  id, title: id, type: "dinner", cuisine: "French", prepMinutes: 20, servings: 4, freezerFriendly: false, batchFriendly: false, fridgeDays: null,
  variantGroupId: null, variantCount: 0, mine: false, private: false, linkOnly: false, linkHost: null, note: null, leftOut: [], protein: null, fish: false, cookWith: [], handsOn: null, ingredients: [], outOfSeason: [], seasonal: false, favourited: false, favCount: 0, thumbsUp: 0, thumbsDown: 0,
  lastWeek: false, twoWeeksAgo: false, score: 0, ...extra,
});

test("picker: favourites first, recommended by score, seasonal next, variants collapse to one", () => {
  const list = [card("fav", { favourited: true }), card("hot", { score: 5 }), card("ok", { score: 1 }), card("seas", { seasonal: true }), card("plain"), card("v1", { variantGroupId: "g" }), card("v2", { variantGroupId: "g" })];
  const p = pickerSections(list);
  assert.deepEqual(p.favourites.map((c) => c.id), ["fav"]);
  assert.deepEqual(p.recommended.map((c) => c.id), ["hot", "ok"]);
  assert.deepEqual(p.seasonal.map((c) => c.id), ["seas"]);
  assert.deepEqual(p.others.map((c) => c.id), ["plain", "v1"], "second variant hidden");
  assert.equal(collapseVariants(list).filter((c) => c.variantGroupId).length, 1);
});

test("recipe cards: family overrides apply, season and history flags are computed", () => {
  const cards = buildRecipeCards({
    viewerId: "u1", month: 12, lastWeek: "2026-12-05", twoWeeksAgo: "2026-11-28",
    recipes: [{ id: "r1", title: "Soup", type: "soup", cuisine: "French", prepMinutes: 20, servings: 4, freezerFriendly: true, batchFriendly: true, fridgeDays: 3, variantGroupId: null, createdBy: "u1", ownerFamilyId: "f", private: false, sourceUrl: null, note: null, cookWith: [], handsOnMinutes: null }],
    base: [
      { recipeId: "r1", ingredientId: "leek", name: "leek", isProduce: true, category: "vegetables", contains: [], quantity: 3, unit: "piece", note: null, optional: false, proteinPer100g: null, pieceGrams: null },
      { recipeId: "r1", ingredientId: "cream", name: "cream", isProduce: false, category: "dairy & eggs", contains: ["dairy"], quantity: 100, unit: "ml", note: null, optional: false, proteinPer100g: null, pieceGrams: null },
    ],
    overrides: [{ recipeId: "r1", ingredientId: "cream", quantity: null, unit: null, removed: true }],
    seasons: [{ ingredientId: "leek", months: [10, 11, 12] }],
    favourites: [{ recipeId: "r1", userId: "u1" }, { recipeId: "r1", userId: "u2" }],
    ratings: [{ recipeId: "r1", value: 1 }, { recipeId: "r1", value: -1 }],
    cooked: [{ recipeId: "r1", weekStart: "2026-12-05" }],
  });
  const c = cards[0];
  assert.deepEqual(c.ingredients.map((i) => i.name), ["leek"], "removed line is gone for this family");
  assert.equal(c.seasonal, true);
  assert.equal(c.mine, true);
  assert.equal(c.favCount, 2);
  assert.equal(c.favourited, true);
  assert.equal(c.lastWeek, true);
  assert.equal(c.thumbsUp, 1);
  assert.equal(c.thumbsDown, 1);
  assert.equal(c.score, recipeScore({ favCount: 2, thumbsUp: 1, thumbsDown: 1, cookedLast6Months: 1, seasonal: true, lastWeek: true, twoWeeksAgo: false }));
});

test("shopping: units never mix, null quantities stay listed, substitutes get their own line", () => {
  const lines = aggregateShopping([
    { ingredientId: "c", name: "carrot", category: "vegetables", quantity: 200, unit: "g" },
    { ingredientId: "c", name: "carrot", category: "vegetables", quantity: 100, unit: "g" },
    { ingredientId: "c", name: "carrot", category: "vegetables", quantity: 2, unit: "piece" },
    { ingredientId: "s", name: "salt", category: "spices", quantity: null, unit: null },
  ]);
  assert.equal(lines.length, 3);
  assert.equal(lines.find((l) => l.unit === "g")!.quantity, 300);
  assert.equal(lines.find((l) => l.name === "salt")!.quantity, null);
});

test("fill: recent dishes come last, cuisines vary, taken recipes are never repeated, one dessert at most", () => {
  const c = (id: string, over: Partial<FillCand> = {}): FillCand => ({ id, score: 1, cuisine: "French", batch: true, quick: true, recent: false, main: true, dessert: false, ...over });
  const pool = [c("old", { recent: true, score: 9 }), c("a"), c("b", { cuisine: "Thai" }), c("c", { cuisine: "Indian" }), c("taken"), c("cake", { main: false, dessert: true, score: 3 })];
  const picks = fillPlan(pool, 6, new Set(["taken"]));
  const ids = picks.map((p) => p.recipeId);
  assert.ok(!ids.includes("taken") && !ids.includes("cake"));
  assert.ok(ids.indexOf("old") === -1 || ids.indexOf("old") > ids.indexOf("a"), "recent dish ranks after fresh ones");
  assert.equal(new Set(picks.map((p) => pool.find((x) => x.id === p.recipeId)!.cuisine)).size >= 2, true);
  assert.equal(pickDessert(pool, new Set(["cake"])), null, "no dessert left");
  assert.equal(fillPlan([], 6, new Set()).length, 0, "nothing to pick from");
});

test("allergen guess: look-alikes and plant-based swaps are not flagged", () => {
  assert.deepEqual(inferContains("oat milk"), []);
  assert.deepEqual(inferContains("peanut butter").sort(), ["nuts"]);
  assert.deepEqual(inferContains("vegan mayonnaise"), []);
  assert.deepEqual(inferContains("coconut cream"), []);
  assert.deepEqual(inferContains("cream cheese"), ["dairy"]);
  assert.deepEqual(inferContains("prawn crackers").sort(), ["gluten", "shellfish"]);
  assert.deepEqual(inferContains("flour", ["egg"]).sort(), ["egg", "gluten"], "existing flags are kept");
});

test("ingredient rows: names are trimmed, quantities bounded, units fixed", () => {
  assert.ok(ingredientRowSchema.safeParse({ name: " leek ", quantity: 2, unit: "piece", note: null, category: "vegetables" }).success);
  assert.equal(ingredientRowSchema.safeParse({ name: "", quantity: 1, unit: "g", note: null, category: "pantry" }).success, false);
  assert.equal(ingredientRowSchema.safeParse({ name: "x", quantity: -1, unit: "g", note: null, category: "pantry" }).success, false);
  assert.equal(ingredientRowSchema.safeParse({ name: "x", quantity: 1, unit: "cup", note: null, category: "pantry" }).success, false);
});

test("shopping totals add weights, volumes and spoons across units, and pick the friendly unit", () => {
  const line = (id: string, quantity: number | null, unit: Parameters<typeof aggregateShopping>[0][number]["unit"]) => ({ ingredientId: id, name: id, category: "pantry", quantity, unit });
  const one = (items: ReturnType<typeof line>[]) => { const [l] = aggregateShopping(items); return [l.quantity, l.unit, l.baseUnit, l.key]; };
  assert.deepEqual(one([line("flour", 200, "g"), line("flour", 1, "kg")]), [1.2, "kg", "g", "flour|g"]);
  assert.deepEqual(one([line("flour", 400, "g"), line("flour", 300, "g")]), [700, "g", "g", "flour|g"], "stays in grams below a kilo");
  assert.deepEqual(one([line("milk", 500, "ml"), line("milk", 1, "l")]), [1.5, "l", "ml", "milk|ml"]);
  assert.deepEqual(one([line("oil", 3, "tsp"), line("oil", 1, "tbsp")]), [2, "tbsp", "tsp", "oil|tsp"]);
  assert.deepEqual(one([line("oil", 1, "tsp"), line("oil", 1, "tbsp")]), [4, "tsp", "tsp", "oil|tsp"], "not a whole number of tablespoons");
  assert.equal(aggregateShopping([line("egg", 6, "piece"), line("egg", 100, "g")]).length, 2, "counted units never mix with weights");
  assert.deepEqual(one([line("salt", null, "g"), line("salt", 5, "g")]), [5, "g", "g", "salt|g"], "unknown amounts do not erase known ones");
  assert.deepEqual(one([line("pepper", null, null)]), [null, null, null, "pepper|"]);
});

test("herbs never count as out of season", () => {
  assert.equal(tracksSeason({ isProduce: true, category: "herbs" }), false);
  assert.equal(tracksSeason({ isProduce: true, category: "vegetables" }), true);
  assert.equal(tracksSeason({ isProduce: false, category: "pantry" }), false);
  const [c] = buildRecipeCards({
    viewerId: "u", month: 12, lastWeek: "a", twoWeeksAgo: "b",
    recipes: [{ id: "r", title: "Tart", type: "lunch", cuisine: "French", prepMinutes: 20, servings: 4, freezerFriendly: false, batchFriendly: false, fridgeDays: null, variantGroupId: null, createdBy: "x", ownerFamilyId: "f", private: false, sourceUrl: null, note: null, cookWith: [], handsOnMinutes: null }],
    base: [
      { recipeId: "r", ingredientId: "leek", name: "leek", isProduce: true, category: "vegetables", contains: [], quantity: 2, unit: "piece", note: null, optional: false, proteinPer100g: null, pieceGrams: null },
      { recipeId: "r", ingredientId: "tarragon", name: "tarragon", isProduce: true, category: "herbs", contains: [], quantity: 2, unit: "tbsp", note: null, optional: false, proteinPer100g: null, pieceGrams: null },
    ],
    overrides: [], seasons: [{ ingredientId: "leek", months: [12] }, { ingredientId: "tarragon", months: [6, 7] }], favourites: [], ratings: [], cooked: [],
  });
  assert.deepEqual(c.outOfSeason, []);
  assert.equal(c.seasonal, true, "out-of-season herbs do not stop a recipe being seasonal");
});

test("caption import: follows Ingredients and Method headings, ignores hashtags, links and emoji", () => {
  const r = parseCaption(`Creamy leek soup 🍲
Ingredients:
• 3 leeks, sliced
✅ 500 g potatoes
- 1 l vegetable stock
Method:
1. Soften the leeks in butter for 8 minutes.
2) Add potatoes and stock, then simmer for 20 minutes.
Step 3: Blend until smooth.
Full video: https://youtu.be/abc123
#soup #vegan @someone`);
  assert.equal(r.title, "Creamy leek soup");
  assert.deepEqual(r.ingredients.map((i) => [i.quantity, i.unit, i.name, i.note]), [[3, "piece", "leeks", "sliced"], [500, "g", "potatoes", null], [1, "l", "vegetable stock", null]]);
  assert.deepEqual(r.steps, ["Soften the leeks in butter for 8 minutes.", "Add potatoes and stock, then simmer for 20 minutes.", "Blend until smooth."]);
});

test("caption import: without headings it guesses by line shape", () => {
  const r = parseCaption(`Quick garlic noodles
200 g noodles
2 tbsp soy sauce
3 cloves garlic
Boil the noodles for 4 minutes and drain them well.
Fry the garlic in oil, add the sauce and toss everything together.`);
  assert.equal(r.title, "Quick garlic noodles");
  assert.equal(r.ingredients.length, 3);
  assert.equal(r.steps.length, 2);
  assert.deepEqual(parseCaption("   \n\n"), { title: null, ingredients: [], steps: [] });
  assert.equal(parseCaption("Just a sentence about how good this tastes today.").title, null, "a sentence is not a title");
});

test("link labels name the platform", () => {
  assert.equal(linkLabel("https://www.youtube.com/watch?v=1"), "YouTube");
  assert.equal(linkLabel("https://youtu.be/abc"), "YouTube");
  assert.equal(linkLabel("https://vm.tiktok.com/xyz/"), "TikTok");
  assert.equal(linkLabel("https://www.instagram.com/reel/1/"), "Instagram");
  assert.equal(linkLabel("https://blog.example.com/p"), "blog.example.com");
  assert.equal(linkLabel("not a url"), "not a url");
});

test("protein: estimates per portion from weights, refuses patchy data", () => {
  assert.deepEqual(inferProtein("chicken breast"), { protein: 23, piece: 150 });
  assert.deepEqual(inferProtein("coconut milk"), { protein: 2, piece: null });
  assert.equal(inferProtein("paprika").protein, null);
  assert.equal(gramsOf(2, "tbsp", null), 30);
  assert.equal(gramsOf(1, "kg", null), 1000);
  assert.equal(gramsOf(2, "piece", 55), 110);
  assert.equal(gramsOf(2, "piece", null), null);
  const line = (quantity: number | null, unit: "g" | "piece" | null, proteinPer100g: number | null, pieceGrams: number | null, category = "pantry") => ({ quantity, unit, proteinPer100g, pieceGrams, category });
  // 400 g chicken breast (92 g) + 2 eggs (13.75 g), 4 servings
  assert.equal(estimateProtein([line(400, "g", 23, 150, "meat"), line(2, "piece", 12.5, 55, "dairy & eggs"), line(2, "piece", null, null, "spices")], 4), 26);
  assert.equal(estimateProtein([line(400, "g", null, null, "meat")], 4), null, "an unknown meat line voids the estimate");
  assert.equal(estimateProtein([line(2, "piece", 12.5, null, "dairy & eggs")], 4), null, "cannot weigh a piece");
  assert.equal(estimateProtein([{ ...line(100, "g", 20, null, "meat"), optional: true }, line(50, "g", 10, null)], 1), 5, "optional lines are ignored");
});

test("portions: kids count for half in shopping and in the diet split", () => {
  const eating = [{ name: "A", tags: [], portion: 1 }, { name: "B", tags: ["gluten-free"], portion: 1 }, { name: "K1", tags: [], portion: 0.5 }, { name: "K2", tags: [], portion: 0.5 }];
  assert.equal(totalPortions(eating, 0), 3);
  assert.equal(totalPortions(eating, 1), 4);
  const sub = { id: "gfp", name: "gluten-free pasta", category: "pantry" };
  const r = splitByDiet({ ingredientId: "pasta", name: "pasta", category: "pantry", quantity: 300, contains: ["gluten"] }, eating, 0, () => sub);
  assert.deepEqual(r.lines.map((l) => l.quantity), [200, 100], "B has a third of the portions");
  const card = { id: "r", servings: 3, ingredients: [{ ingredientId: "x", name: "rice", category: "pantry", contains: [], quantity: 300, unit: "g" as const }, { ingredientId: "o", name: "fried onions", category: "pantry", contains: [], quantity: 50, unit: "g" as const, optional: true }] };
  const { inputs } = shoppingInputs([{ recipeId: "r", meals: 1 }], new Map([["r", card]]), eating, 0, new Map());
  assert.deepEqual(inputs.map((i) => [i.name, i.quantity]), [["rice", 300]], "3 portions of a 3-serving recipe, optional side left off the list");
});

test("week view: evenings, keeps-until warnings, protein against goals, fish note", () => {
  const cards = new Map([
    ["stew", { id: "stew", fridgeDays: 3, freezerFriendly: true, protein: 30, fish: false }],
    ["soup", { id: "soup", fridgeDays: 3, freezerFriendly: false, protein: null, fish: false }],
    ["cod", { id: "cod", fridgeDays: null, freezerFriendly: false, protein: 35, fish: true }],
  ]);
  const entries = [
    { id: "e1", recipeId: "stew", title: "Stew", kind: "batch" as const, meals: 3, days: [0, 1, 5] },
    { id: "e2", recipeId: "soup", title: "Soup", kind: "batch" as const, meals: 2, days: [4] },
    { id: "e3", recipeId: "cod", title: "Cod", kind: "fresh" as const, meals: 1, days: [2] },
  ];
  const ev = buildEvenings({ weekStart: "2026-12-05", entries, cards, cookDay: 0, members: [{ name: "A", portion: 1, proteinTarget: 120, proteinOther: 40 }, { name: "K", portion: 0.5, proteinTarget: null, proteinOther: 0 }] });
  assert.equal(ev.length, 7);
  assert.equal(ev[0].label, "Sat");
  assert.equal(ev[0].dishes[0].warning, null);
  assert.equal(ev[5].dishes[0].warning, "Freeze it after cooking, thaw the day before", "day 5 is past 3 safe days");
  assert.equal(ev[4].dishes[0].warning, "Will not keep this long");
  assert.equal(ev[2].protein[0].dinner, 35);
  assert.equal(ev[2].protein.length, 1, "only people with a goal get a bar");
  assert.equal(ev[4].protein[0].guessed, true, "soup has no estimate");
  assert.equal(cookOffset(6, null), 0);
  assert.equal(cookOffset(6, 0), 1, "Sunday after a Saturday start");
  assert.equal(unassignedMeals(entries), 1);
  assert.equal(fishNote(entries, cards).meals, 1);
  assert.match(fishNote([], cards).note, /No fish yet/);
});

test("batch session: respects the oven, the burners and the parallel limit", () => {
  const kit = { burners: 4, maxParallel: 3, extras: ["oven"] };
  const tasks = [
    { id: "a", title: "Chilli", minutes: 60, cookWith: ["hob"] }, { id: "b", title: "Curry", minutes: 45, cookWith: ["hob"] },
    { id: "c", title: "Bake", minutes: 50, cookWith: ["oven"] }, { id: "d", title: "Soup", minutes: 40, cookWith: ["hob"] },
    { id: "e", title: "Gratin", minutes: 40, cookWith: ["oven"] },
  ];
  const { items, endsAt } = scheduleSession(tasks, kit, 660);
  const at = (t: number) => items.filter((i) => i.start <= t && i.end > t);
  for (let t = 660; t < endsAt; t += 5) {
    assert.ok(at(t).length <= 3, `at most 3 at ${clock(t)}`);
    assert.ok(at(t).filter((i) => i.resource === "oven").length <= 1, "one oven");
  }
  assert.equal(items.find((i) => i.id === "a")!.start, 660, "the longest dish starts first");
  assert.ok(items.find((i) => i.id === "e")!.start >= items.find((i) => i.id === "c")!.end || items.find((i) => i.id === "c")!.start >= items.find((i) => i.id === "e")!.end, "the two oven dishes do not overlap");
  const noOven = scheduleSession([{ id: "x", title: "Bake", minutes: 30, cookWith: ["oven"] }], { burners: 2, maxParallel: 2, extras: [] }, 600);
  assert.equal(noOven.items[0].resource, "hob");
  assert.match(noOven.items[0].note ?? "", /No oven/);
  assert.equal(clock(785), "13:05");
});

test("household profile reads like the notes a person would write", () => {
  const md = householdProfileMarkdown({
    familyName: "De Conto", weekStartDay: "Saturday", mealTarget: 10, batchDay: "Sunday", batchStart: "11:00", fishOnTheDay: true, burners: 4, maxParallel: 3, extras: ["oven", "cookeo"],
    members: [{ name: "Alex", portion: 1, dietTags: ["gluten-free"], proteinTarget: 125, proteinOther: 40 }, { name: "Lou", portion: 0.5, dietTags: [], proteinTarget: null, proteinOther: 0 }],
    leaveOut: ["garlic", "onion"], routine: [{ label: "Skyr", amount: "7 pots", category: "dairy & eggs" }],
  });
  assert.ok(householdProfileMarkdown({ familyName: "x", weekStartDay: "Monday", mealTarget: null, batchDay: "Monday", batchStart: "10:00", fishOnTheDay: false, burners: 2, maxParallel: 2, extras: [], members: [], leaveOut: [], routine: [] }).includes("No special rule for fish"));
  for (const must of ["# Household profile: De Conto", "**Alex:** a full adult portion; diet: gluten-free; protein target 125 g a day, of which about 40 g", "**Lou:** 50% of an adult portion", "Sunday, starting at 11:00", "4 burners, but at most 3", "oven, cookeo", "- garlic", "- onion", "Skyr (7 pots), dairy & eggs", "never batch-cooked"]) {
    assert.ok(md.includes(must), must);
  }
});

test("fish rule: cards only flag fish when the family has the rule on", () => {
  const input = (fishRule: boolean) => buildRecipeCards({
    viewerId: "u", month: 12, lastWeek: "a", twoWeeksAgo: "b", fishRule,
    recipes: [{ id: "r", title: "Salmon", type: "dinner", cuisine: "French", prepMinutes: 20, servings: 4, freezerFriendly: false, batchFriendly: false, fridgeDays: null, variantGroupId: null, createdBy: "x", ownerFamilyId: "f", private: false, sourceUrl: null, note: null, cookWith: [], handsOnMinutes: null }],
    base: [{ recipeId: "r", ingredientId: "s", name: "salmon", isProduce: false, category: "fish & seafood", contains: ["fish"], quantity: 400, unit: "g", note: null, optional: false, proteinPer100g: 20, pieceGrams: null }],
    overrides: [], seasons: [], favourites: [], ratings: [], cooked: [],
  })[0];
  assert.equal(input(true).fish, true);
  assert.equal(input(false).fish, false);
  assert.equal(input(true).protein, 20, "400 g salmon at 20 g per 100 g, 4 portions");
});

test("isIsoDay: rejects impossible and out-of-range dates", () => {
  assert.equal(isIsoDay("2026-11-28"), true);
  assert.equal(isIsoDay("2026-02-30"), false);
  assert.equal(isIsoDay("0000-01-01"), false);
  assert.equal(isIsoDay("9999-12-31"), false);
});

test("fill: a fish dish is never suggested as a batch dish, even when the recipe is batch friendly", () => {
  const card = { id: "f", score: 1, cuisine: "Other", batchFriendly: true, prepMinutes: 40, lastWeek: false, twoWeeksAgo: false, linkOnly: false, type: "dinner", fish: true, ingredients: [], variantGroupId: null } as unknown as Parameters<typeof toFillCand>[0];
  assert.equal(toFillCand(card).batch, false);
  assert.equal(toFillCand({ ...card, fish: false }).batch, true);
  const pool = [toFillCand(card), toFillCand({ ...card, id: "stew", fish: false })];
  for (let i = 0; i < 20; i++) assert.ok(!fillPlan(pool, 3, new Set()).some((p) => p.kind === "batch" && p.recipeId === "f"));
});

test("fish rule: salmon makes a fish dish, worcestershire or fish sauce does not, and oyster mushrooms are not shellfish", () => {
  assert.equal(isFreshFish({ name: "salmon fillet", contains: ["fish"] }), true);
  assert.equal(isFreshFish({ name: "king prawn", contains: ["shellfish"] }), true);
  assert.equal(isFreshFish({ name: "worcestershire sauce", contains: ["fish", "gluten"] }), false);
  assert.equal(isFreshFish({ name: "fish sauce", contains: ["fish"] }), false);
  assert.equal(isFreshFish({ name: "chicken stock", contains: [] }), false);
  assert.ok(!inferContains("oyster mushroom").includes("shellfish"));
  assert.ok(inferContains("oyster sauce").includes("shellfish"), "the allergen flag stays for oyster sauce");
});

const fc = (id: string, fresh: string[], over: Partial<FillCand> = {}): FillCand => ({ id, score: 1, cuisine: id, batch: true, quick: true, recent: false, main: true, dessert: false, fresh, ...over });

test("fill: dishes that share ingredients with the week rank higher", () => {
  const cabbageStew = fc("have", ["cabbage", "carrot", "beef"]);
  const withCabbage = fc("a", ["cabbage", "apple", "pork"]);
  const without = fc("b", ["fennel", "orange", "lamb"]);
  assert.equal(overlapBonus(withCabbage, [cabbageStew]), 1);
  assert.equal(overlapBonus(without, [cabbageStew]), 0);
  for (let i = 0; i < 10; i++) {
    const picks = fillPlan([without, withCabbage, cabbageStew], 1, new Set(["have"]));
    assert.equal(picks[0].recipeId, "a", "the dish that uses the cabbage wins an otherwise equal tie");
  }
});

test("fill: two near-identical dishes are not both suggested, unless nothing else is left", () => {
  const a = fc("stew1", ["beef", "carrot", "onion", "celery"]);
  const b = fc("stew2", ["beef", "carrot", "onion", "leek"]);
  const c = fc("soup", ["pumpkin", "leek", "potato"]);
  assert.equal(similar(a, b), true);
  assert.equal(similar(a, c), false);
  assert.equal(similar(fc("x", [], { group: "g" }), fc("y", [], { group: "g" })), true, "versions of one dish");
  for (let i = 0; i < 10; i++) {
    const ids = fillPlan([a, b, c], 2, new Set()).map((p) => p.recipeId);
    assert.equal(ids.length, 2);
    assert.ok(!(ids.includes("stew1") && ids.includes("stew2")), "never both stews while a soup is available");
  }
  assert.equal(fillPlan([a, b], 2, new Set()).length, 2, "falls back to similar dishes so the week still fills");
  assert.equal(similar(a, fc("existing", ["beef", "carrot", "onion", "potato"])), true, "an existing entry counts too");
  const withExisting = fillPlan([a, c, fc("other", ["beef", "carrot", "onion", "potato"])], 1, new Set(["other"]));
  assert.equal(withExisting[0].recipeId, "soup", "avoids a copy of what is already planned");
});

test("guarded actions: expected failures come back as an error, real bugs still throw", async () => {
  assert.deepEqual(await guarded(async () => {})(), { ok: true });
  assert.deepEqual(await guarded(async () => { throw new UserError("You’re the only one here."); })(), { error: "You’re the only one here." });
  const zodResult = await guarded(async () => { z.string().min(3).parse("a"); })();
  assert.ok("error" in zodResult && /Check what you typed/.test(zodResult.error));
  await assert.rejects(guarded(async () => { throw new Error("database is down"); })(), /database is down/);
  await assert.rejects(guarded(async () => { const e = new Error("NEXT_REDIRECT"); throw e; })(), /NEXT_REDIRECT/);
});

test("sortRecipes: newest first, popular by favourites then newest", () => {
  const stats = new Map([["a", { createdAt: 1, favs: 5 }], ["b", { createdAt: 3, favs: 1 }], ["c", { createdAt: 2, favs: 5 }]]);
  const list = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "gone" }];
  assert.deepEqual(sortRecipes(list, "new", stats).map((r) => r.id), ["b", "c", "a", "gone"]);
  assert.deepEqual(sortRecipes(list, "popular", stats).map((r) => r.id), ["c", "a", "b", "gone"]);
});

test("slugs: readable, safe, stable on edit", () => {
  assert.equal(slugify("Crème brûlée & vanilla"), "creme-brulee-and-vanilla");
  assert.equal(slugify("Grandma’s leek soup!!"), "grandmas-leek-soup");
  assert.equal(slugify("New"), "new-recipe");
  assert.equal(slugify("🍲"), "recipe");
  assert.equal(slugify("0b9c4e1a-1111-4222-8333-444455556666"), "0b9c4e1a-1111-4222-8333-444455556666-recipe");
  assert.ok(slugify("x".repeat(200)).length <= 60);
  assert.equal(pickSlug("Leek soup", new Set(["leek-soup", "leek-soup-2"])), "leek-soup-3");
  assert.equal(pickSlug("Leek soup", new Set()), "leek-soup");
  assert.ok(slugFits("leek-soup-2", "Leek soup") && slugFits("leek-soup", "Leek Soup") && !slugFits("leek-soup", "Potato soup") && !slugFits("leek-soup-extra", "Leek soup"));
  assert.equal(recipeHref({ id: "abc", slug: null }), "/recipes/abc");
  assert.equal(recipeHref({ id: "abc", slug: "leek-soup" }), "/recipes/leek-soup");
});

test("dietShort: LF and GF, with a safe fallback", () => {
  assert.equal(dietShort("lactose-free"), "LF");
  assert.equal(dietShort("gluten-free"), "GF");
  assert.equal(dietShort(undefined), "Diet");
  assert.equal(dietShort("something new"), "Diet");
});

test("shoppingInputs groups missing swaps per recipe", () => {
  const eating = [{ name: "Emma", tags: ["gluten-free"] }, { name: "Kim", tags: ["lactose-free"] }];
  const line = (ingredientId: string, name: string, contains: string[]) => ({ ingredientId, name, category: "pantry", contains, quantity: 100, unit: "g" as const });
  const cards = new Map([
    ["r1", { id: "r1", title: "Lasagne", slug: "lasagne", servings: 4, ingredients: [line("flour", "flour", ["gluten"]), line("cheese", "cheese", ["dairy"])] }],
    ["r2", { id: "r2", title: "Pie", slug: null, servings: 4, ingredients: [line("flour", "flour", ["gluten"])] }],
  ]);
  const { unresolvedByRecipe } = shoppingInputs([{ recipeId: "r1", meals: 1 }, { recipeId: "r2", meals: 1 }, { recipeId: "r1", meals: 1 }], cards, eating, 0, new Map());
  assert.deepEqual(unresolvedByRecipe.map((r) => [r.title, r.items.map((i) => i.name)]), [["Lasagne", ["flour", "cheese"]], ["Pie", ["flour"]]]);
  assert.deepEqual(unresolvedByRecipe[0].items[0].members, ["Emma"]);
});

test("groupByPerson lists each person once with their ingredients", () => {
  assert.deepEqual(
    groupByPerson([{ name: "flour", members: ["Emma", "Kim"] }, { name: "cheese", members: ["Kim"] }, { name: "pasta", members: ["Emma"] }]),
    [{ person: "Emma", names: ["flour", "pasta"] }, { person: "Kim", names: ["flour", "cheese"] }],
  );
  assert.deepEqual(groupByPerson([]), []);
});

test("shopQuantity rounds whole things up and keeps weights", async () => {
  const { shopQuantity } = await import("@/lib/domain/units");
  assert.equal(shopQuantity(1.3, "bunch"), "2 bunches");
  assert.equal(shopQuantity(2.0000001, "clove"), "2 cloves");
  assert.equal(shopQuantity(0.4, "piece"), "1 pc");
  assert.equal(shopQuantity(1.37, "kg"), "1.4 kg");
  assert.equal(shopQuantity(237, "g"), "250 g");
  assert.equal(shopQuantity(42, "ml"), "45 ml");
  assert.equal(shopQuantity(1.5, "tsp"), "1.5 tsp");
  assert.equal(shopQuantity(null, "kg"), "");
});

test("canonicalIngredient folds duplicate spellings", async () => {
  const { canonicalIngredient } = await import("@/lib/domain/ingredient-line");
  assert.deepEqual(canonicalIngredient({ name: "Garlic cloves", quantity: 3, unit: "piece" }), { name: "garlic", quantity: 3, unit: "clove" });
  assert.deepEqual(canonicalIngredient({ name: "cm ginger", quantity: 2, unit: "piece" }), { name: "ginger", quantity: 10, unit: "g" });
  assert.deepEqual(canonicalIngredient({ name: "tbsp dill", quantity: 1, unit: "piece" }), { name: "dill", quantity: 1, unit: "tbsp" });
  assert.deepEqual(canonicalIngredient({ name: "leek", quantity: 1, unit: "piece" }), { name: "leek", quantity: 1, unit: "piece" });
  assert.equal(parseLine("2 garlic cloves")?.name, "garlic");
});
