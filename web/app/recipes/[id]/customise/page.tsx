import { resolveRecipe } from "@/lib/server/slug";
import { notFound } from "next/navigation";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { customisationIngredients, ingredients, recipeCustomisations, recipeIngredients, recipes } from "@/lib/db/schema";
import { requireUser } from "@/lib/server/session";
import { ingredientNames } from "@/lib/server/queries";
import Link from "next/link";
import { contributionCount } from "@/lib/server/rewards";
import { CUSTOMISE_NEED } from "@/lib/domain/rewards";
import { btnOutline, btnPrimary, card } from "@/components/ui";
import { CustomiseForm, type CustRow } from "@/components/CustomiseForm";

const num = (v: string | number | null | undefined): string => (v === null || v === undefined ? "" : String(Number(v)));

export const metadata = { title: "Our version", robots: { index: false, follow: false } };

export default async function CustomisePage({ params }: { params: Promise<{ id: string }> }) {
  const { id: param } = await params;
  const ref = await resolveRecipe(param);
  if (!ref) notFound();
  const id = ref.id;
  const viewer = await requireUser();
  const [rec] = await db.select().from(recipes).where(eq(recipes.id, id));
  if (!rec || rec.archivedAt || rec.hiddenAt || rec.private) notFound();
  if ((await contributionCount(viewer.userId)) < CUSTOMISE_NEED) {
    return (
      <section className={`${card} grid max-w-lg gap-4`}>
        <h1 className="font-display text-2xl font-semibold">Almost there</h1>
        <p className="text-muted">“Our version” unlocks once you have shared a recipe of your own. Add one (it takes a minute, or let an AI helper do it) and come back.</p>
        <div className="flex gap-2"><Link href="/recipes/new" className={btnPrimary}>Add a recipe</Link><Link href={`/recipes/${id}`} className={btnOutline}>Back</Link></div>
      </section>
    );
  }

  const base = await db.select({ ingredientId: recipeIngredients.ingredientId, name: ingredients.name, category: ingredients.category, quantity: recipeIngredients.quantity, unit: recipeIngredients.unit })
    .from(recipeIngredients).innerJoin(ingredients, eq(ingredients.id, recipeIngredients.ingredientId))
    .where(eq(recipeIngredients.recipeId, id)).orderBy(asc(recipeIngredients.position));
  const overrides = await db.select().from(customisationIngredients)
    .where(and(eq(customisationIngredients.recipeId, id), eq(customisationIngredients.familyId, viewer.familyId)));
  const [note] = await db.select().from(recipeCustomisations)
    .where(and(eq(recipeCustomisations.recipeId, id), eq(recipeCustomisations.familyId, viewer.familyId)));
  const names = await ingredientNames();

  const override = new Map(overrides.map((o) => [o.ingredientId, o]));
  const baseIds = new Set(base.map((b) => b.ingredientId));
  const addedIds = overrides.filter((o) => !baseIds.has(o.ingredientId) && !o.removed).map((o) => o.ingredientId);
  const addedMeta = addedIds.length
    ? await db.select({ id: ingredients.id, name: ingredients.name, category: ingredients.category }).from(ingredients).where(inArray(ingredients.id, addedIds))
    : [];
  const addedById = new Map(addedMeta.map((m) => [m.id, m]));

  const baseRows: CustRow[] = base.map((b) => {
    const o = override.get(b.ingredientId);
    return {
      key: b.ingredientId, name: b.name, isBase: true, category: b.category, kept: !o?.removed,
      quantity: num(o?.quantity ?? b.quantity), unit: (o ? o.unit : b.unit) ?? "",
      baseLabel: `Original: ${b.quantity ?? ""} ${b.unit ?? ""}`.trim(),
    };
  });
  const addedRows: CustRow[] = addedIds.map((id) => {
    const o = override.get(id)!;
    const m = addedById.get(id);
    return { key: id, name: m?.name ?? "", isBase: false, category: m?.category ?? "other", kept: true, quantity: num(o.quantity), unit: o.unit ?? "", baseLabel: "" };
  });

  return (
    <div className="grid max-w-3xl gap-6">
      <div>
        <p className="text-sm text-muted">Our version of</p>
        <h1 className="font-display text-3xl font-semibold">{rec.title}</h1>
      </div>
      <CustomiseForm recipeId={id} initialRows={[...baseRows, ...addedRows]} initialNote={note?.note ?? ""} names={names} />
    </div>
  );
}
