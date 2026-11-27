import { test } from "node:test";
import assert from "node:assert/strict";
import { parseLine, nameCandidates } from "@/lib/domain/ingredient-line";
import { ingredientOverlap, sharedDishWord } from "@/lib/domain/duplicates";
import { applyOverrides, diffToOverrides, type Line, type Override } from "@/lib/domain/customisation";
import { aggregateShopping } from "@/lib/domain/shopping";
import { scaleQuantity } from "@/lib/domain/quantity";
import { splitByDiet, type Substitute } from "@/lib/domain/diet";
import { batchDishCount, fillPlan, pickDessert, type FillCand } from "@/lib/domain/fill";
import { inferContains } from "@/lib/domain/allergens";
import { isPrivateIp } from "@/lib/domain/url-guard";
import { apiRecipeSchema } from "@/lib/domain/recipe-api";
import { creditFor, initialsOf, isQualifying, nextStar, starsFor, VARIANTS_NEED } from "@/lib/domain/rewards";
import { pageWindow } from "@/lib/domain/pagination";
import { shoppingInputs } from "@/lib/domain/shopping";
import { justArrived, leavingSoon } from "@/lib/domain/seasons";
import { addDays, weekStartFor } from "@/lib/domain/dates";
import { importFromHtml } from "@/lib/domain/recipe-import";
import { recipeScore } from "@/lib/domain/scoring";
import { eatingPeople, peopleCount } from "@/lib/domain/plan";

test("parses ingredient lines", () => {
  assert.deepEqual(parseLine("200 g carrots"), { quantity: 200, unit: "g", name: "carrots", note: null });
  assert.deepEqual(parseLine("2 leeks"), { quantity: 2, unit: "piece", name: "leeks", note: null });
  assert.deepEqual(parseLine("2 cloves garlic, finely chopped"), { quantity: 2, unit: "clove", name: "garlic", note: "finely chopped" });
  assert.deepEqual(parseLine("1/2 tsp salt"), { quantity: 0.5, unit: "tsp", name: "salt", note: null });
  assert.deepEqual(parseLine("olive oil"), { quantity: null, unit: null, name: "olive oil", note: null });
});

test("matches plural names", () => {
  assert.ok(nameCandidates("leeks").includes("leek"));
  assert.ok(nameCandidates("tomatoes").includes("tomato"));
});

test("overlap ratio uses the bigger recipe", () => {
  const r = ingredientOverlap(new Set(["1", "2", "3", "4", "5", "6"]), new Set(["1", "2", "3", "4", "5", "9"]));
  assert.equal(r.shared, 5);
  assert.ok(Math.abs(r.ratio - 5 / 6) < 1e-9);
});

test("customisation: diff then apply round-trips", () => {
  const base: Line[] = [
    { ingredientId: "sugar", quantity: 150, unit: "g" },
    { ingredientId: "egg", quantity: 2, unit: "piece" },
  ];
  const desired: Override[] = [
    { ingredientId: "sugar", quantity: 100, unit: "g", removed: false },
    { ingredientId: "egg", quantity: 2, unit: "piece", removed: true },
    { ingredientId: "poppy", quantity: 1, unit: "tbsp", removed: false },
  ];
  const overrides = diffToOverrides(base, desired);
  assert.equal(overrides.length, 3);
  assert.deepEqual(applyOverrides(base, overrides).map((l) => [l.ingredientId, l.quantity, l.status]), [
    ["sugar", 100, "changed"],
    ["poppy", 1, "added"],
  ]);
});

test("shopping sums same unit only and scales by portions", () => {
  const scaled = scaleQuantity(200, 8, 4);
  const lines = aggregateShopping([
    { ingredientId: "carrot", name: "carrot", category: "vegetables", quantity: scaled, unit: "g" },
    { ingredientId: "carrot", name: "carrot", category: "vegetables", quantity: scaled, unit: "g" },
    { ingredientId: "carrot", name: "carrot", category: "vegetables", quantity: 2, unit: "piece" },
  ]);
  assert.deepEqual(lines.map((l) => [l.unit, l.quantity]), [["g", 800], ["piece", 2]]);
});

test("seasonality edges and week start", () => {
  assert.equal(justArrived([6, 7], 6), true);
  assert.equal(leavingSoon([6, 7], 7), true);
  assert.equal(weekStartFor("2026-11-23", 6), "2026-11-21");
  assert.equal(weekStartFor("2026-11-21", 6), "2026-11-21");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
});

test("imports schema.org recipe JSON-LD", () => {
  const html = `<script type="application/ld+json">{"@graph":[{"@type":"Recipe","name":"Soup","recipeYield":"4 servings","totalTime":"PT1H15M","recipeIngredient":["2 leeks"],"recipeInstructions":[{"@type":"HowToStep","text":"Chop."}]}]}</script>`;
  const r = importFromHtml(html);
  assert.ok(r);
  assert.equal(r.title, "Soup");
  assert.equal(r.servings, 4);
  assert.equal(r.prepMinutes, 75);
  assert.deepEqual(r.instructions, ["Chop."]);
});

test("diet split: 4 people, 1 gluten-free, 400 g → 300 g + 100 g substitute", () => {
  const eating = [{ name: "Alex", tags: [] }, { name: "Sam", tags: [] }, { name: "Kim", tags: [] }, { name: "Emma", tags: ["gluten-free"] }];
  const sub: Substitute = { id: "gfpasta", name: "gluten-free pasta", category: "pantry" };
  const r = splitByDiet({ ingredientId: "pasta", name: "pasta", category: "pantry", quantity: 400, contains: ["gluten"] }, eating, 0, (t) => (t === "gluten-free" ? sub : undefined));
  assert.deepEqual(r.lines.map((l) => [l.name, l.quantity, l.forNames]), [["pasta", 300, []], ["gluten-free pasta", 100, ["Emma"]]]);
  assert.deepEqual(r.unresolved, []);
});

test("diet split: conflict without substitute stays regular and is reported", () => {
  const r = splitByDiet({ ingredientId: "flour", name: "flour", category: "pantry", quantity: 200, contains: ["gluten"] }, [{ name: "Emma", tags: ["gluten-free"] }, { name: "Alex", tags: [] }], 0, () => undefined);
  assert.deepEqual(r.lines.map((l) => l.quantity), [200]);
  assert.deepEqual(r.unresolved, ["Emma"]);
});

test("fill: mains only, batch dishes first, no repeats, varied cuisine", () => {
  const c = (id: string, cuisine: string, batch: boolean, quick: boolean, main = true): FillCand => ({ id, score: 1, cuisine, batch, quick, recent: false, main, dessert: !main });
  const pool = [c("a", "French", true, false), c("b", "French", true, false), c("c", "Thai", true, false), c("d", "Thai", false, true), c("e", "Thai", false, true), c("pud", "French", true, true, false)];
  assert.deepEqual(fillPlan(pool, 4, new Set()).map((p) => [p.recipeId, p.kind, p.meals]), [["a", "batch", 3], ["d", "fresh", 1]]);
  assert.ok(!fillPlan(pool, 8, new Set()).some((p) => p.recipeId === "pud"), "dessert never a main");
  assert.deepEqual(fillPlan(pool, 8, new Set()).map((p) => p.kind), ["batch", "batch", "fresh", "fresh"]);
  assert.equal(pickDessert(pool, new Set())?.recipeId, "pud");
  assert.equal(batchDishCount(8), 2);
  assert.equal(batchDishCount(2), 0);
});

test("allergen guess adds missing flags and skips look-alikes", () => {
  assert.deepEqual(inferContains("mayonnaise"), ["egg"]);
  assert.deepEqual(inferContains("couscous"), ["gluten"]);
  assert.deepEqual(inferContains("coconut milk"), []);
  assert.deepEqual(inferContains("butter bean"), []);
  assert.deepEqual(inferContains("gluten-free pasta"), []);
  assert.deepEqual(inferContains("chicken stock cube").sort(), ["gluten", "meat"]);
});

test("private addresses are rejected", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "192.168.0.5", "172.16.0.1", "::1", "fd00::1", "::ffff:127.0.0.1", "0.0.0.0"]) assert.equal(isPrivateIp(ip), true, ip);
  for (const ip of ["93.184.216.34", "2606:4700:4700::1111"]) assert.equal(isPrivateIp(ip), false, ip);
});

test("empty household still scales the shopping list", () => {
  const people = eatingPeople([], []);
  assert.equal(people.length, 1);
  const { inputs } = shoppingInputs([{ recipeId: "r", meals: 3 }], new Map([["r", { id: "r", servings: 10, ingredients: [{ ingredientId: "i", name: "apple", category: "fruit", contains: [], quantity: 6, unit: "piece" as const }] }]]), people, 0, new Map());
  assert.equal(inputs[0].quantity, 1.8);
});

test("score adds favourites and thumbs, subtracts recent weeks", () => {
  const base = { favCount: 0, thumbsUp: 0, thumbsDown: 0, cookedLast6Months: 0, seasonal: false, lastWeek: false, twoWeeksAgo: false };
  assert.equal(recipeScore({ ...base, favCount: 2, thumbsUp: 1 }), 8);
  assert.equal(recipeScore({ ...base, lastWeek: true }), -5);
});

test("people count excludes absent members and adds extras", () => {
  const members = [{ id: "a" }, { id: "b" }];
  assert.equal(peopleCount(members, { absentMemberIds: ["b"], extraPeople: 2 }), 3);
  assert.equal(peopleCount([], { absentMemberIds: [], extraPeople: 0 }), 1);
});

test("sharedDishWord links dishes by a shared non-generic title word", () => {
  assert.equal(sharedDishWord("Lentil lasagne (vegan)", "Classic beef lasagnes"), "lasagn");
  assert.equal(sharedDishWord("Air fryer brownies", "Chocolate brownie cake"), "browni");
  assert.equal(sharedDishWord("Chicken curry", "Chicken lasagne"), null);
});

test("API recipe schema fills defaults, rejects unknown keys and bad units", () => {
  const ok = apiRecipeSchema.safeParse({ title: "Soup", servings: 4, prepMinutes: 20, type: "soup", cuisine: "French", instructions: ["Soften the leeks in butter.", "Add the stock and simmer.", "Blend until smooth."], ingredients: [{ name: "leek", quantity: 2, unit: "piece" }] });
  assert.ok(ok.success);
  if (ok.success) { assert.equal(ok.data.onDuplicate, "ask"); assert.equal(ok.data.ingredients[0].category, "other"); assert.equal(ok.data.sourceUrl, null); }
  const base = { title: "Soup", servings: 4, prepMinutes: 20, type: "soup", cuisine: "French", instructions: ["Soften the leeks in butter.", "Add the stock and simmer.", "Blend until smooth."], ingredients: [{ name: "leek", quantity: 2, unit: "piece" }] };
  assert.equal(apiRecipeSchema.safeParse({ ...base, mystery: 1 }).success, false);
  assert.equal(apiRecipeSchema.safeParse({ ...base, instructions: ["Cook it."] }).success, false, "thin methods are refused");
  assert.equal(apiRecipeSchema.safeParse({ ...base, ingredients: [{ name: "leek", quantity: 2, unit: "cup" }] }).success, false);
  assert.equal(apiRecipeSchema.safeParse({ ...base, sourceUrl: "javascript:alert(1)" }).success, false);
});

test("rewards: only complete recipes count; stars at 5, 10, 15, 25", () => {
  assert.equal(isQualifying({ ingredientCount: 3, stepCount: 2 }), true);
  assert.equal(isQualifying({ ingredientCount: 2, stepCount: 5 }), false);
  assert.deepEqual([0, 4, 5, 9, 10, 14, 15, 24, 25, 80].map(starsFor), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
  assert.equal(nextStar(12)?.remaining, 3);
  assert.equal(nextStar(12)?.stars, 3);
  assert.equal(nextStar(25), null);
  assert.equal(VARIANTS_NEED, 25);
});

test("credit: initials by default, full name on request", () => {
  assert.equal(initialsOf("Alex Martin"), "AM");
  assert.equal(initialsOf("  zoé  de la Fontaine "), "ZD");
  assert.equal(initialsOf(""), "?");
  assert.equal(creditFor("Alex Martin", false), "AM");
  assert.equal(creditFor("Alex Martin", true), "Alex Martin");
});

test("page window: fits all, short on phones, active page stays inside", () => {
  assert.deepEqual(pageWindow(1, 3, 3), [1, 2, 3]);
  assert.deepEqual(pageWindow(1, 10, 3), [1, 2, 3]);
  assert.deepEqual(pageWindow(5, 10, 3), [4, 5, 6]);
  assert.deepEqual(pageWindow(10, 10, 3), [8, 9, 10]);
  assert.deepEqual(pageWindow(2, 10, 7), [1, 2, 3, 4, 5, "…", 10]);
  assert.deepEqual(pageWindow(6, 10, 7), [1, "…", 5, 6, 7, "…", 10]);
  assert.deepEqual(pageWindow(9, 10, 7), [1, "…", 6, 7, 8, 9, 10]);
});
