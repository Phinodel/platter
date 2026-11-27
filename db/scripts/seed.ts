import "../load-env";
import { db, eq } from "@/lib/db";
import { ingredientSubstitutes, ingredients, produceSeasons } from "@/lib/db/schema";
import { FRANCE_PRODUCE, PANTRY, SUBSTITUTES } from "../seed/ingredients";

// Belgium shares France's calendar. The UK drops the Mediterranean crops that don't ripen outdoors there.
// ponytail: approximation of national calendars, replace with sourced data if accuracy matters.
const COUNTRIES: { code: string; skip: string[] }[] = [
  { code: "FR", skip: [] },
  { code: "BE", skip: [] },
  { code: "GB", skip: ["apricot", "fig", "melon", "nectarine", "peach", "artichoke", "aubergine", "grape"] },
];

const seedProduce = async (p: (typeof FRANCE_PRODUCE)[number]) => {
  const [row] = await db
    .insert(ingredients)
    .values({ name: p.name, category: p.category, isProduce: true })
    .onConflictDoUpdate({ target: ingredients.name, set: { category: p.category, isProduce: true } })
    .returning({ id: ingredients.id });
  for (const c of COUNTRIES) {
    if (c.skip.includes(p.name)) continue;
    await db
      .insert(produceSeasons)
      .values({ ingredientId: row.id, countryCode: c.code, months: p.months })
      .onConflictDoUpdate({ target: [produceSeasons.ingredientId, produceSeasons.countryCode], set: { months: p.months } });
  }
};

const seedPantry = (p: (typeof PANTRY)[number]) =>
  db.insert(ingredients).values({ name: p.name, category: p.category, contains: p.contains ?? [] })
    .onConflictDoUpdate({ target: ingredients.name, set: { category: p.category, contains: p.contains ?? [] } });

const idOf = async (name: string) => {
  const [r] = await db.select({ id: ingredients.id }).from(ingredients).where(eq(ingredients.name, name));
  return r.id;
};

const seedSubstitute = async (s: (typeof SUBSTITUTES)[number]) => {
  const [ingredientId, substituteId] = await Promise.all([idOf(s.ingredient), idOf(s.substitute)]);
  await db.insert(ingredientSubstitutes).values({ ingredientId, dietTag: s.tag, substituteId })
    .onConflictDoUpdate({ target: [ingredientSubstitutes.ingredientId, ingredientSubstitutes.dietTag], set: { substituteId } });
};

const main = async () => {
  await Promise.all(FRANCE_PRODUCE.map(seedProduce));
  await Promise.all(PANTRY.map(seedPantry));
  await Promise.all(SUBSTITUTES.map(seedSubstitute));
  console.log(`Seeded ${FRANCE_PRODUCE.length} produce, ${PANTRY.length} pantry items and ${SUBSTITUTES.length} substitutes.`);
};

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
