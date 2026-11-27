import "../load-env";
import { db, eq } from "@/lib/db";
import { families, recipes } from "@/lib/db/schema";
import { recipeDraftSchema, type RecipeDraft } from "@/lib/domain/recipe-draft";
import { insertRecipe } from "@/lib/server/recipe-write";
import { STARTER_RECIPES } from "../seed/recipes";
import { SOURCED_RECIPES } from "../seed/recipes-sourced";
import { loadLibrary } from "../seed/library";
import { inferCookWith } from "../seed/cook-with";

const STARTER_FAMILY = "Starter library";

const starterFamilyId = async (): Promise<string> => {
  const [existing] = await db.select({ id: families.id }).from(families).where(eq(families.name, STARTER_FAMILY));
  if (existing) return existing.id;
  const [created] = await db.insert(families).values({ name: STARTER_FAMILY }).returning({ id: families.id });
  return created.id;
};

const exists = async (title: string) => {
  const [r] = await db.select({ id: recipes.id }).from(recipes).where(eq(recipes.title, title));
  return r !== undefined;
};

const addOne = async (familyId: string, draft: RecipeDraft): Promise<"added" | "skipped"> => {
  if (await exists(draft.title)) return "skipped";
  const input = { ...draft, sourceUrl: draft.sourceUrl ?? "", cookWith: draft.cookWith.length ? draft.cookWith : inferCookWith(draft.instructions) };
  await insertRecipe(recipeDraftSchema.parse(input), familyId, "starter", null, null);
  return "added";
};

const main = async () => {
  const familyId = await starterFamilyId();
  const results = await [...STARTER_RECIPES, ...SOURCED_RECIPES, ...loadLibrary()].reduce<Promise<("added" | "skipped")[]>>(
    async (acc, r) => [...(await acc), await addOne(familyId, r)],
    Promise.resolve([]),
  );
  const added = results.filter((r) => r === "added").length;
  console.log(`Starter recipes: ${added} added, ${results.length - added} already there.`);
};

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
