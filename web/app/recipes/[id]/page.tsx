import type { Metadata } from "next";
import { JsonLd } from "@/components/JsonLd";
import { isoDuration } from "@/lib/domain/json-ld";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { Submit } from "@/components/Submit";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { favourites, ingredients, profiles, recipeCustomisations, recipeIngredients, recipes } from "@/lib/db/schema";
import { getFamily, getMembers, loadRecipeCards, loadSubstitutes } from "@/lib/server/queries";
import { dietReminders } from "@/lib/domain/diet";
import { setSubstituteAction } from "@/app/actions/diet";
import { currentUserOrNull, requireViewer } from "@/lib/server/session";
import { isAdminEmail } from "@/lib/server/admin";
import { ConfirmButton } from "@/components/ConfirmButton";
import { todayParis, weekStartFor } from "@/lib/domain/dates";
import { addToNextPlan, archiveRecipe } from "@/app/actions/recipes";
import { FavouriteButton } from "@/components/FavouriteButton";
import { BackToRecipes } from "@/components/BackToRecipes";
import { resolveRecipe } from "@/lib/server/slug";
import { ShareButton } from "@/components/CopyText";
import { Lock } from "lucide-react";
import { tracksSeason } from "@/lib/domain/cards";
import { ReportForm } from "@/components/ReportForm";
import { contributionCount } from "@/lib/server/rewards";
import { CUSTOMISE_NEED, VARIANTS_NEED } from "@/lib/domain/rewards";
import { btnOutline, btnPrimary, cap, card, chip, h2, input, tint } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";

const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };
const qty = (q: number | null, u: string | null) => (q === null ? "" : u && u !== "piece" ? `${q} ${u}` : `${q}`);

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id: param } = await params;
  const ref = await resolveRecipe(param);
  if (!ref) return { title: "Recipe", robots: { index: false } };
  const id = ref.id;
  const path = `/recipes/${ref.slug ?? id}`;
  const [r] = await db.select({ title: recipes.title, type: recipes.type, cuisine: recipes.cuisine, prep: recipes.prepMinutes, servings: recipes.servings, private: recipes.private, gone: sql<boolean>`${recipes.archivedAt} is not null or ${recipes.hiddenAt} is not null` }).from(recipes).where(eq(recipes.id, id));
  // A private title (a saved link), a deleted or a hidden recipe never goes into a page title, a preview or a search result.
  if (!r || r.private || r.gone) return { title: "Recipe", robots: { index: false, follow: false } };
  const names = await db.select({ name: ingredients.name }).from(recipeIngredients).innerJoin(ingredients, eq(ingredients.id, recipeIngredients.ingredientId)).where(eq(recipeIngredients.recipeId, id)).orderBy(asc(recipeIngredients.position)).limit(8);
  const description = `${cap(r.type)} · ${r.cuisine} · ${r.prep} min · serves ${r.servings}. Made with ${names.map((n) => n.name).join(", ")}. Add it to your week on Platter.`;
  return { title: r.title, description, alternates: { canonical: path }, openGraph: { type: "article", title: `${r.title} · Platter`, description, url: path }, twitter: { card: "summary_large_image", title: r.title, description } };
}

export default async function RecipePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id: param } = await params;
  const ref = await resolveRecipe(param);
  if (!ref) notFound();
  const id = ref.id;
  const sp = await searchParams;
  // The readable address is the one address: an id or an old name redirects there (keeping ?from=... and the rest).
  if (ref.slug && param !== ref.slug) {
    const qs = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]).toString();
    permanentRedirect(`/recipes/${ref.slug}${qs ? `?${qs}` : ""}`);
  }
  const viewer = await requireViewer();
  const fam = await getFamily(viewer.familyId);
  const cards = await loadRecipeCards({ familyId: viewer.familyId, userId: viewer.userId, countryCode: fam.countryCode, weekStart: weekStartFor(todayParis(), fam.weekStartDay) });
  const card0 = cards.find((c) => c.id === id);
  if (!card0) notFound();
  // Independent reads go out together instead of one after another.
  const [[rec], base, [note], [fav], shared, members, subs] = await Promise.all([
    db.select().from(recipes).where(eq(recipes.id, id)),
    db.select({ ingredientId: recipeIngredients.ingredientId, name: ingredients.name, isProduce: ingredients.isProduce, category: ingredients.category, optional: recipeIngredients.optional, quantity: recipeIngredients.quantity, unit: recipeIngredients.unit, note: recipeIngredients.note })
    .from(recipeIngredients).innerJoin(ingredients, eq(ingredients.id, recipeIngredients.ingredientId)).where(eq(recipeIngredients.recipeId, id)).orderBy(asc(recipeIngredients.position)),
    db.select().from(recipeCustomisations).where(and(eq(recipeCustomisations.recipeId, id), eq(recipeCustomisations.familyId, viewer.familyId))),
    db.select().from(favourites).where(and(eq(favourites.userId, viewer.userId), eq(favourites.recipeId, id))),
    viewer.guest ? 0 : contributionCount(viewer.userId),
    getMembers(viewer.familyId),
    loadSubstitutes(viewer.familyId),
  ]);
  if (!rec) notFound(); // the cached library can lag a moment behind a direct deletion
  if (card0.linkOnly && rec.sourceUrl) {
    return (
      <article className="grid max-w-2xl gap-6">
        <BackToRecipes />
        <header className="grid gap-3">
          <h1 className="font-display text-3xl font-semibold">{rec.title}</h1>
          <div className="flex flex-wrap gap-2 text-sm">
            <span className={`${chip} ${tint.grey}`}>Saved link · {card0.linkHost}</span>
            <span className={`${chip} ${tint.olive}`}>Private: only your family sees this</span>
          </div>
        </header>
        <section className={`${card} grid gap-4`}>
          <a href={rec.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className={`${btnPrimary} justify-self-start`}>Open on {card0.linkHost} ↗</a>
          {card0.note && <p className="text-sm"><span className="text-muted">Note: </span>{card0.note}</p>}
          <div className="flex flex-wrap gap-2">
            <ActionForm action={addToNextPlan.bind(null, id)}><Submit className={btnOutline}>Add to plan</Submit></ActionForm>
            <Link href={`/recipes/${id}/edit`} className={btnOutline}>Edit link</Link>
          </div>
          <p className="text-xs text-muted">Want the ingredients on your shopping list? Add the recipe properly and keep this link as its source.</p>
        </section>
      </article>
    );
  }
  const [editor] = note ? await db.select({ name: profiles.displayName }).from(profiles).where(eq(profiles.id, note.updatedBy)) : [];
  const canCustomise = shared >= CUSTOMISE_NEED;
  const canSeeVersions = shared >= VARIANTS_NEED;
  const reminders = dietReminders(card0.ingredients, members, subs);
  const others = card0.variantGroupId ? cards.filter((c) => c.variantGroupId === card0.variantGroupId && c.id !== id && !c.mine) : [];
  const mine = new Set(card0.ingredients.map((l) => l.ingredientId));
  const removedInOurs = base.filter((b) => !mine.has(b.ingredientId));
  const inSeason = new Set(card0.ingredients.filter((l) => tracksSeason(l) && !card0.outOfSeason.includes(l.name)).map((l) => l.ingredientId));
  const original = sp.view === "original";
  const isOwner = rec.ownerFamilyId === viewer.familyId;
  const isAdmin = !viewer.guest && isAdminEmail((await currentUserOrNull())?.email);
  const from = sp.from?.startsWith("/plan/") ? sp.from : null;
  const fromQuery = from ? `from=${encodeURIComponent(from)}` : "";
  const hasOurVersion = !!note?.note || card0.ingredients.some((l) => l.status !== "same") || removedInOurs.length > 0;

  const publicRecipe = !rec.private && !rec.archivedAt && !rec.hiddenAt;
  return (
    <article className="grid gap-6">
      {publicRecipe && (
        <JsonLd data={{
          "@context": "https://schema.org", "@type": "Recipe", name: rec.title, url: `${SITE_URL}/recipes/${ref.slug ?? id}`,
          recipeCategory: cap(rec.type), recipeCuisine: rec.cuisine, recipeYield: `${rec.servings} servings`, prepTime: isoDuration(rec.prepMinutes),
          recipeIngredient: base.map((b) => [qty(b.quantity === null ? null : Number(b.quantity), b.unit), b.name].filter(Boolean).join(" ")),
          recipeInstructions: rec.instructions.map((text) => ({ "@type": "HowToStep", text })),
          publisher: { "@type": "Organization", name: SITE_NAME, url: SITE_URL }, // the family’s own tweaks and the person’s name stay out of it
        }} />
      )}
      {from ? <Link href={from} className="text-sm text-muted hover:text-ink">← Planner</Link> : <BackToRecipes />}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="grid gap-3">
          <h1 className="font-display text-3xl font-semibold">{rec.title}</h1>
          <div className="flex flex-wrap gap-2 text-sm">
            <span className={`${chip} bg-card border border-line`}>{cap(rec.type)}</span>
            <span className={`${chip} bg-card border border-line`}>{rec.cuisine}</span>
            <span className={`${chip} bg-card border border-line`}>{rec.prepMinutes} min</span>
            <span className={`${chip} bg-card border border-line`}>Serves {rec.servings}</span>
            {rec.batchFriendly && !card0.fish && <span className={`${chip} ${tint.orange}`}>Batch-cook friendly</span>}
            {rec.freezerFriendly && <span className={`${chip} ${tint.blue}`}>Freezer-friendly</span>}
            {card0.protein !== null && <span className={`${chip} bg-card border border-line`}>≈{card0.protein} g protein a portion (estimate)</span>}
            {rec.cookWith.map((m) => <span key={m} className={`${chip} bg-card border border-line capitalize`}>{m}</span>)}
            {rec.handsOnMinutes !== null && <span className={`${chip} bg-card border border-line`}>{rec.handsOnMinutes} min hands-on</span>}
            {rec.fridgeDays !== null && <span className={`${chip} bg-card border border-line`}>Keeps {rec.fridgeDays} days</span>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ShareButton path={`/recipes/${ref.slug ?? id}`} title={rec.title} />
          {!viewer.guest && <FavouriteButton recipeId={id} on={!!fav} className="border border-line bg-card" />}
          {isOwner && <Link href={`/recipes/${id}/edit`} className={btnOutline}>Edit</Link>}
          {isAdmin && !isOwner && (<ActionForm action={archiveRecipe.bind(null, id)}>
            <ConfirmButton message="Delete this recipe for everyone? Only the title and ingredients will be kept." label="Delete (admin)" className="inline-flex min-h-11 items-center rounded-full border border-dot-pink bg-t-pink px-4 text-sm" />
          </ActionForm>)}
          {viewer.guest
            ? <Link href="/signup" className={btnOutline}>Sign up to make it yours</Link>
            : canCustomise
              ? <Link href={`/recipes/${id}/customise`} className={btnOutline}>Make it ours</Link>
              : <Link href="/recipes/new" className={`${btnOutline} text-muted`} title="Share one recipe of your own to unlock this"><Lock className="size-4" aria-hidden />Make it ours</Link>}
          <ActionForm action={addToNextPlan.bind(null, id)}><Submit className={btnPrimary}>Add to plan</Submit></ActionForm>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <section className={`${card} grid content-start gap-3`} aria-labelledby="ings">
          <div className="flex items-center justify-between gap-3">
            <h2 id="ings" className={h2}>Ingredients</h2>
            {hasOurVersion && (
              <div className="flex rounded-full border border-line p-1 text-sm">
                <Link href={`/recipes/${id}${fromQuery ? `?${fromQuery}` : ""}`} className={`inline-flex items-center rounded-full px-3 py-1.5 ${!original ? "bg-olive text-on-olive" : "text-muted"}`}>Our version</Link>
                <Link href={`/recipes/${id}?view=original${fromQuery ? `&${fromQuery}` : ""}`} className={`inline-flex items-center rounded-full px-3 py-1.5 ${original ? "bg-olive text-on-olive" : "text-muted"}`}>Original</Link>
              </div>
            )}
          </div>
          {note && !original && <p className="text-sm text-muted">Changed by {editor?.name ?? "someone in your family"}</p>}
          {original ? (
            <ul className="grid gap-1.5">
              {base.map((b) => (
                <li key={b.ingredientId} className="flex items-center gap-2 rounded-xl px-2 py-1.5">
                  <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                    <span>{b.name}{b.note ? <span className="text-muted">, {b.note}</span> : null}</span>
                    {tracksSeason(b) && inSeason.has(b.ingredientId) && <span className={`${chip} ${tint.sage}`}>in season</span>}
                    {b.optional && <span className="text-xs text-muted">optional, on the side</span>}
                  </span>
                  <span className="text-sm text-muted">{qty(b.quantity === null ? null : Number(b.quantity), b.unit)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <>
              <ul className="grid gap-1.5">
                {card0.ingredients.map((l) => (
                  <li key={l.ingredientId} className={`flex flex-wrap items-center gap-2 rounded-xl px-2 py-1.5 ${l.status === "changed" ? tint.orange : ""}`}>
                    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                      <span>{l.name}{l.note ? <span className="text-muted">, {l.note}</span> : null}</span>
                      {tracksSeason(l) && inSeason.has(l.ingredientId) && <span className={`${chip} ${tint.sage}`}>in season</span>}
                      {l.optional && <span className="text-xs text-muted">optional, on the side</span>}
                      {l.status === "added" && <span className="text-xs text-muted">added by your family</span>}
                      {l.status === "changed" && <span className="text-xs text-muted">changed</span>}
                    </span>
                    {l.status === "changed" && <span className="text-sm text-muted line-through">{qty(l.baseQuantity, l.baseUnit)}</span>}
                    <span className="text-sm">{qty(l.quantity, l.unit)}</span>
                  </li>
                ))}
                {removedInOurs.map((b) => (
                  <li key={`r-${b.ingredientId}`} className="flex items-center gap-2 px-2 py-1.5 text-muted"><span className="flex-1 line-through">{b.name}</span><span className="text-xs">removed</span></li>
                ))}
              </ul>
              {card0.leftOut.length > 0 && <p className="text-xs text-muted">Left out for your family: {card0.leftOut.join(", ")}.</p>}
              {card0.outOfSeason.length > 0 && <p className="text-xs text-muted">Out of season: {card0.outOfSeason.join(", ")}</p>}
            </>
          )}
        </section>

        <div className="grid content-start gap-6">
          <section className={`${card} grid gap-3`} aria-labelledby="method">
            <h2 id="method" className={h2}>Method</h2>
            <ol className="grid list-decimal gap-3 pl-5">
              {rec.instructions.map((s, i) => <li key={i}>{s}</li>)}
              {rec.instructions.length === 0 && <li className="text-muted">No method saved.</li>}
            </ol>
            {(rec.sourceUrl || rec.credit) && (
              <p className="text-sm text-muted">
                Source: {rec.sourceUrl ? <a href={rec.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="underline hover:text-ink">{hostOf(rec.sourceUrl)}</a> : rec.credit}
                {rec.sourceUrl && rec.credit ? <> · shared by {rec.credit}</> : null}
              </p>
            )}
            {!viewer.guest && !isOwner && !card0.mine && <ReportForm recipeId={id} />}
            {note?.note && (
              <div className="rounded-2xl border border-dashed border-line p-4">
                <p className="text-sm font-medium">Our note</p>
                <p className="text-sm">{note.note}</p>
              </div>
            )}
          </section>
          {reminders.length > 0 && (
            <section className={`${card} grid gap-3`} aria-labelledby="diet">
              <h2 id="diet" className={h2}>Diet check</h2>
              <p className="text-xs text-muted">A helpful guess from the ingredient names. Always check labels, especially for allergies.</p>
              <ul className="grid gap-2">
                {reminders.filter((r) => r.sub).map((r) => (
                  <li key={r.key} className={`rounded-xl px-3 py-2 text-sm ${tint.sage}`}>{`${r.tag[0].toUpperCase()}${r.tag.slice(1)} (${r.who}): ${r.name} → ${r.sub?.name}`}</li>
                ))}
              </ul>
              {reminders.filter((r) => !r.sub).map((r) => viewer.guest ? null : (<ActionForm key={r.key} action={setSubstituteAction} className="grid gap-2 rounded-xl border border-dashed border-line p-3 sm:grid-cols-[1fr_auto] sm:items-end">
                  <input type="hidden" name="ingredientId" value={r.ingredientId} />
                  <input type="hidden" name="tag" value={r.tag} />
                  <label className="grid gap-1 text-sm text-muted">{r.tag} ({r.who}): {r.name} → substitute
                    <input name="substitute" required maxLength={120} placeholder="e.g. gluten-free flour blend" className={input} />
                  </label>
                  <Submit className={btnOutline}>Save swap</Submit>
                </ActionForm>
              ))}
            </section>
          )}
          {!canSeeVersions && card0.mine && others.length > 0 && (
            <section className={`${card} flex items-center gap-3`} aria-label="Versions locked">
              <Lock className="size-5 shrink-0 text-muted" aria-hidden />
              <p className="text-sm text-muted">{others.length} {others.length === 1 ? "cook has" : "cooks have"} made their own version of your recipe. Reach 4 stars ({VARIANTS_NEED - shared} more {VARIANTS_NEED - shared === 1 ? "recipe" : "recipes"}) to peek at {others.length === 1 ? "it" : "them"}, anonymously.</p>
            </section>
          )}
          {canSeeVersions && card0.mine && others.length > 0 && (
            <section className={`${card} grid gap-3`} aria-labelledby="versions">
              <h2 id="versions" className={h2}>How other cooks twisted it ({others.length})</h2>
              <p className="text-xs text-muted">Shown without names or links, just what they changed.</p>
              <ul className="grid gap-3">
                {others.map((o, i) => {
                  const mine = new Map(card0.ingredients.map((l) => [l.ingredientId, l.name]));
                  const theirs = new Map(o.ingredients.map((l) => [l.ingredientId, l.name]));
                  const adds = [...theirs].filter(([id]) => !mine.has(id)).map(([, n]) => n);
                  const skips = [...mine].filter(([id]) => !theirs.has(id)).map(([, n]) => n);
                  return (
                    <li key={o.id} className="grid gap-1 rounded-2xl bg-t-grey px-4 py-3 text-sm">
                      <span className="font-medium">Version {i + 1}</span>
                      {adds.length > 0 && <span>Adds: {adds.join(", ")}</span>}
                      {skips.length > 0 && <span className="text-muted">Skips: {skips.join(", ")}</span>}
                      {adds.length === 0 && skips.length === 0 && <span className="text-muted">Same ingredients, different method or amounts.</span>}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      </div>
    </article>
  );
}
