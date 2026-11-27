import { resolveRecipe } from "@/lib/server/slug";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { ingredients, recipeIngredients, recipes } from "@/lib/db/schema";
import { requireUser } from "@/lib/server/session";
import { ingredientNames } from "@/lib/server/queries";
import { LinkRecipeForm } from "@/components/LinkRecipeForm";
import { RecipeForm, type FormState } from "@/components/RecipeForm";
import { ConfirmButton } from "@/components/ConfirmButton";
import { archiveRecipe } from "@/app/actions/recipes";
import { card } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";

export const metadata = { title: "Edit recipe", robots: { index: false, follow: false } };

export default async function EditRecipePage({ params }: { params: Promise<{ id: string }> }) {
  const { id: param } = await params;
  const ref = await resolveRecipe(param);
  if (!ref) notFound();
  const id = ref.id;
  const viewer = await requireUser();
  const [rec] = await db.select().from(recipes).where(eq(recipes.id, id));
  if (!rec || rec.archivedAt || rec.ownerFamilyId !== viewer.familyId) notFound();
  if (rec.private) {
    return (
      <div className="grid max-w-3xl gap-6">
        <h1 className="font-display text-3xl font-semibold">Edit saved link</h1>
        <LinkRecipeForm recipeId={id} initial={{ title: rec.title, url: rec.sourceUrl ?? "", note: rec.instructions[0] ?? "" }} />
        <section className={`${card} grid gap-3`}>
          <h2 className="font-display text-lg font-semibold">Delete</h2>
          <p className="text-sm text-muted">Removes the link. Past plans keep the title.</p>
          <ActionForm action={archiveRecipe.bind(null, id)}>
            <ConfirmButton message="Delete this saved link?" label="Delete link" className="inline-flex min-h-11 items-center rounded-full border border-dot-pink bg-t-pink px-4 text-sm" />
          </ActionForm>
        </section>
      </div>
    );
  }
  const lines = await db.select({ name: ingredients.name, category: ingredients.category, quantity: recipeIngredients.quantity, unit: recipeIngredients.unit, note: recipeIngredients.note, optional: recipeIngredients.optional })
    .from(recipeIngredients).innerJoin(ingredients, eq(ingredients.id, recipeIngredients.ingredientId)).where(eq(recipeIngredients.recipeId, id)).orderBy(asc(recipeIngredients.position));
  const names = await ingredientNames();
  const initial: FormState = {
    title: rec.title, servings: String(rec.servings), prepMinutes: String(rec.prepMinutes), type: rec.type, cuisine: rec.cuisine,
    freezerFriendly: rec.freezerFriendly, batchFriendly: rec.batchFriendly, fridgeDays: rec.fridgeDays === null ? "" : String(rec.fridgeDays),
    sourceUrl: rec.sourceUrl ?? "", instructions: rec.instructions.join("\n"),
    shareFullName: false, cookWith: rec.cookWith, handsOn: rec.handsOnMinutes === null ? "" : String(rec.handsOnMinutes),
    rows: lines.map((l) => ({ name: l.name, quantity: l.quantity === null ? "" : String(Number(l.quantity)), unit: l.unit ?? "", note: l.note ?? "", category: l.category, contains: [], optional: l.optional })),
  };
  return (
    <div className="grid max-w-6xl gap-6">
      <h1 className="font-display text-3xl font-semibold">Edit recipe</h1>
      <RecipeForm mode="edit" recipeId={id} initial={initial} names={names} />
      <section className={`${card} grid gap-3`}>
        <h2 className="font-display text-lg font-semibold">Delete</h2>
        <p className="text-sm text-muted">Deleting keeps only the title and ingredients, so past plans still make sense. Instructions, image and source are removed. It disappears from the library and the planner.</p>
        <ActionForm action={archiveRecipe.bind(null, id)}>
          <ConfirmButton message="Delete this recipe? Only the title and ingredients will be kept." label="Delete recipe" className="inline-flex min-h-11 items-center rounded-full border border-dot-pink bg-t-pink px-4 text-sm" />
        </ActionForm>
      </section>
    </div>
  );
}
