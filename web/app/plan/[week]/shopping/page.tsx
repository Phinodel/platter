import { recipeHref } from "@/lib/domain/slug";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getFamily, getMembers, getPantry, getPlan, getPlanEntries, getShoppingItems, loadRecipeCards, loadSubstitutes, type RecipeCard } from "@/lib/server/queries";
import { eatingPeople, peopleCount } from "@/lib/domain/plan";
import { requireViewer } from "@/lib/server/session";
import { AccountPrompt } from "@/components/AccountPrompt";
import { aggregateShopping } from "@/lib/domain/shopping";
import { isIsoDay, weekLabel, weekStartFor } from "@/lib/domain/dates";
import { groupByPerson, shoppingInputs } from "@/lib/domain/shopping";
import { INGREDIENT_CATEGORIES } from "@/lib/domain/lists";
import { ShoppingList, type ManualRow, type ShopRow } from "@/components/ShoppingList";
import { btnPrimary, card } from "@/components/ui";

function qty(q: number | null, unit: string | null) {
  if (q === null) return "";
  return unit && unit !== "piece" ? `${q} ${unit}` : `${q}`;
}

export const metadata = { title: "Shopping list", robots: { index: false, follow: false } };

export default async function ShoppingPage({ params }: { params: Promise<{ week: string }> }) {
  const { week: rawWeek } = await params;
  if (!isIsoDay(rawWeek)) notFound();
  const viewer = await requireViewer();
  if (viewer.guest) return <AccountPrompt title="Shopping list" body="Make a free account to unlock the shopping list. Your plan is safe and waiting." />;
  const fam = await getFamily(viewer.familyId);
  const week = weekStartFor(rawWeek, fam.weekStartDay);
  if (week !== rawWeek) redirect(`/plan/${week}/shopping`);

  const plan = await getPlan(viewer.familyId, week);
  const [entries, members, cards, items, pantry, subs] = await Promise.all([
    plan ? getPlanEntries(plan.id) : Promise.resolve([]),
    getMembers(viewer.familyId),
    loadRecipeCards({ familyId: viewer.familyId, userId: viewer.userId, countryCode: fam.countryCode, weekStart: week }),
    plan ? getShoppingItems(plan.id, viewer.familyId) : Promise.resolve([]),
    getPantry(viewer.familyId),
    loadSubstitutes(viewer.familyId),
  ]);
  if (!plan) {
    return (
      <div className={`${card} grid max-w-lg gap-3`}>
        <h1 className="font-display text-2xl font-semibold">Shopping list</h1>
        <p className="text-muted">No plan for {weekLabel(week)} yet.</p>
        <Link href={`/plan/${week}`} className={btnPrimary}>Plan this week</Link>
      </div>
    );
  }

  const absent = plan.absentMemberIds;
  const eating = eatingPeople(members, absent);
  const cardMap = new Map<string, RecipeCard>(cards.map((c) => [c.id, c]));
  const { inputs, unresolvedByRecipe } = shoppingInputs(entries, cardMap, eating, plan.extraPeople, subs);
  const lines = aggregateShopping(inputs);
  const pantrySet = new Set(pantry.map((p) => p.ingredientId));
  const checked = new Set(items.filter((i) => !i.isManual && i.checked).map((i) => `${i.ingredientId}|${i.unit ?? ""}`));
  const manual = items.filter((i) => i.isManual);
  const people = peopleCount(members, plan);
  const rows: ShopRow[] = lines.map((l) => ({
    key: l.key, ingredientId: l.ingredientId, baseUnit: l.baseUnit, name: l.name, qty: qty(l.quantity, l.unit), forNames: l.forNames, tag: l.tag,
    checked: checked.has(l.key), pantry: pantrySet.has(l.ingredientId), category: l.category,
  }));
  const manualRows: ManualRow[] = manual.map((m) => ({ id: m.id, label: m.label ?? "", category: m.category ?? "other", checked: m.checked, routine: !!m.routineItemId }));
  const categories = INGREDIENT_CATEGORIES.filter((c) => rows.some((r) => !r.pantry && r.category === c) || manualRows.some((m) => m.category === c));

  return (
    <div className="grid gap-6">
      {unresolvedByRecipe.length > 0 && (
        <section className={`${card} grid gap-1.5 p-3`} aria-labelledby="no-sub">
          <h2 id="no-sub" className="text-sm font-medium">Diet check: no swap yet</h2>
          <p className="text-xs text-muted">Bought in the full amount for now. Pick a swap on the recipe and the list updates.</p>
          <ul className="grid gap-x-6 gap-y-2 text-sm md:grid-cols-2">
            {unresolvedByRecipe.map((r) => (
              <li key={r.recipeId} className="grid content-start gap-0.5">
                <Link href={`${recipeHref({ id: r.recipeId, slug: r.slug })}#diet`} className="font-medium underline">{r.title}: pick a swap</Link>
                {groupByPerson(r.items).map((g) => <p key={g.person} className="text-muted"><span className="font-medium text-ink">{g.person}:</span> {g.names.join(", ")}</p>)}
              </li>
            ))}
          </ul>
        </section>
      )}
      {rows.length + manualRows.length === 0 && <p className="text-muted">Nothing to buy yet. Add a few recipes to the <Link href={`/plan/${week}`} className="underline">plan</Link> and the list writes itself.</p>}
      <ShoppingList week={week} subtitle={`${weekLabel(week)} · for ${people} ${people === 1 ? "person" : "people"}`} categories={[...categories]} lines={rows} manual={manualRows} sections={INGREDIENT_CATEGORIES} />
    </div>
  );
}
