import Link from "next/link";
import { Submit } from "@/components/Submit";
import { getFamily, loadRecipeCards } from "@/lib/server/queries";
import { requireViewer } from "@/lib/server/session";
import { todayParis, weekStartFor } from "@/lib/domain/dates";
import { CUISINES_SORTED, RECIPE_TYPES_SORTED } from "@/lib/domain/lists";
import { FilterForm } from "@/components/FilterForm";
import { Pager } from "@/components/Pager";
import { RecipeTile } from "@/components/RecipeTile";
import { contributionCount } from "@/lib/server/rewards";
import { VARIANTS_NEED } from "@/lib/domain/rewards";
import { btnOutline, btnPrimary, cap, input } from "@/components/ui";

export const metadata = {
  title: "Recipes",
  description: "Browse family-friendly recipes that suit batch cooking: filter by freezer-friendly, quick, in season or by ingredient, and add them to your week in one tap.",
  openGraph: { title: "Recipes · Platter", description: "Family-friendly recipes for batch cooking, filtered by season, freezer-friendliness and speed." },
};

export default async function RecipesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const viewer = await requireViewer();
  const fam = await getFamily(viewer.familyId);
  const cards = await loadRecipeCards({ familyId: viewer.familyId, userId: viewer.userId, countryCode: fam.countryCode, weekStart: weekStartFor(todayParis(), fam.weekStartDay) });
  const shared = viewer.guest ? 0 : await contributionCount(viewer.userId);
  const mineCount = cards.filter((r) => r.mine).length;
  const onlyMine = !viewer.guest && !!sp.mine;
  const PAGE_SIZE = 12; // divides evenly into the 1, 2 and 3 column grids
  const terms = (sp.q ?? "").split(",").map((t) => t.trim().toLowerCase()).filter(Boolean);
  const shown = cards.filter((r) =>
    (!onlyMine || r.mine) && (!sp.type || r.type === sp.type) && (!sp.cuisine || r.cuisine === sp.cuisine) &&
    (!sp.quick || r.prepMinutes <= 30) && (!sp.freezer || r.freezerFriendly) && (!sp.batch || r.batchFriendly) &&
    terms.every((t) => r.title.toLowerCase().includes(t) || r.ingredients.some((i) => i.name.toLowerCase().includes(t))));

  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(sp.page)) || 1));
  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">Recipes</h1>
          <p className="text-sm text-muted">{cards.length} recipes to cook from{viewer.guest ? "" : ` · ${mineCount} from you`}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/seasons" className={btnOutline}>Seasonal calendar</Link>
          {!viewer.guest && <a href="/api/export" className={btnOutline}>Download my data</a>}
          {viewer.guest ? <Link href="/signup" className={btnPrimary}>Sign up to add recipes</Link> : <Link href="/recipes/new" className={btnPrimary}>Add a recipe</Link>}
        </div>
      </header>
      {!viewer.guest && (
        <nav className="flex w-fit rounded-full border border-line p-1 text-sm" aria-label="Which recipes">
          <Link href="/recipes" aria-current={!onlyMine ? "page" : undefined} className={`inline-flex min-h-9 items-center rounded-full px-4 ${!onlyMine ? "bg-olive text-on-olive" : "text-muted"}`}>All recipes</Link>
          <Link href="/recipes?mine=1" aria-current={onlyMine ? "page" : undefined} className={`inline-flex min-h-9 items-center rounded-full px-4 ${onlyMine ? "bg-olive text-on-olive" : "text-muted"}`}>My recipes ({mineCount})</Link>
        </nav>
      )}
      <FilterForm className="grid gap-3">
        {onlyMine && <input type="hidden" name="mine" value="1" />}
        <div className="flex gap-2">
          <input name="q" defaultValue={sp.q} placeholder="Search a dish or an ingredient…" aria-label="Search" className={input} />
          <Submit className={btnPrimary}>Search</Submit>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-44 flex-1">
            <select name="type" defaultValue={sp.type ?? ""} aria-label="Type" className={input}><option value="">All types</option>{RECIPE_TYPES_SORTED.map((t) => <option key={t} value={t}>{cap(t)}</option>)}</select>
          </div>
          <div className="min-w-44 flex-1">
            <select name="cuisine" defaultValue={sp.cuisine ?? ""} aria-label="Cuisine" className={input}><option value="">All cuisines</option>{CUISINES_SORTED.map((t) => <option key={t}>{t}</option>)}</select>
          </div>
          <label className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-card px-4 text-sm has-[:checked]:bg-t-olive"><input type="checkbox" name="quick" value="1" defaultChecked={!!sp.quick} className="size-5 accent-[var(--olive)]" />Quick</label>
          <label className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-card px-4 text-sm has-[:checked]:bg-t-olive"><input type="checkbox" name="freezer" value="1" defaultChecked={!!sp.freezer} className="size-5 accent-[var(--olive)]" />Freezer</label>
          <label className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-card px-4 text-sm has-[:checked]:bg-t-olive"><input type="checkbox" name="batch" value="1" defaultChecked={!!sp.batch} className="size-5 accent-[var(--olive)]" />Batch-cook</label>
        </div>
      </FilterForm>
      {shown.length === 0 && <p className="text-muted">{onlyMine && mineCount === 0 ? <>You have not added any recipes yet. <Link href="/recipes/new" className="underline">Add your first</Link> and unlock “Our version”.</> : "Nothing matches that. Try fewer filters?"}</p>}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((r) => <RecipeTile key={r.id} r={r} showVersions={shared >= VARIANTS_NEED} />)}
      </div>
      <Pager page={page} pages={pages} label="Recipe pages" basePath="/recipes" query={new URLSearchParams(Object.entries(sp).filter(([k, v]) => v && k !== "page") as [string, string][]).toString()} />
    </div>
  );
}
