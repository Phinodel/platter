import { recipeHref } from "@/lib/domain/slug";
import Link from "next/link";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { favourites, recipeCustomisations } from "@/lib/db/schema";
import { ActionForm } from "@/components/ActionForm";
import { FavouriteButton } from "@/components/FavouriteButton";
import { Submit } from "@/components/Submit";
import { copyVersionAction } from "@/app/actions/shares";
import { currentUserOrNull, requireUser } from "@/lib/server/session";
import { findShare, sharedBy } from "@/lib/server/shares";
import { initialsOf } from "@/lib/domain/rewards";
import { btnOutline, btnPrimary, cap, card } from "@/components/ui";

export const metadata = { title: "Recipes shared with you", robots: { index: false, follow: false } };

export default async function SharePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const s = await findShare(token);
  if (!s) {
    return (
      <div className={`${card} grid max-w-xl gap-3`}>
        <h1 className="font-display text-2xl font-semibold">This link no longer works</h1>
        <p className="text-muted">Share links last 7 days. Ask for a new one.</p>
        <Link href="/recipes" className={`${btnOutline} justify-self-start`}>Browse recipes</Link>
      </div>
    );
  }
  const by = initialsOf(s.name ?? "");
  // Viewing needs an account: without one, nothing from the link is read or shown.
  if (!(await currentUserOrNull())) {
    const next = encodeURIComponent(`/share/${token}`);
    return (
      <div className={`${card} grid max-w-xl gap-3`}>
        <h1 className="font-display text-2xl font-semibold">{by} shared their recipes with you</h1>
        <p className="text-muted">Sign in or create a free account to see them.</p>
        <div className="flex flex-wrap gap-2">
          <Link href={`/signup?next=${next}`} className={btnPrimary}>Sign up</Link>
          <Link href={`/login?next=${next}`} className={btnOutline}>Sign in</Link>
        </div>
      </div>
    );
  }
  const viewer = await requireUser();
  // Three independent reads, one round trip.
  const [{ recipes, versions }, favRows, mineRows] = await Promise.all([
    sharedBy(s),
    db.select({ id: favourites.recipeId }).from(favourites).where(eq(favourites.userId, viewer.userId)),
    db.select({ id: recipeCustomisations.recipeId }).from(recipeCustomisations).where(eq(recipeCustomisations.familyId, viewer.familyId)),
  ]);
  const favs = new Set(favRows.map((f) => f.id));
  const mine = new Set(mineRows.map((f) => f.id));
  const own = viewer.familyId === s.familyId;
  return (
    <div className="grid max-w-2xl gap-6">
      <header className="grid gap-2">
        <h1 className="font-display text-3xl font-semibold">Recipes shared by {by}</h1>
        <p className="text-muted">Have a look. Nothing is saved unless you choose: ♡ keeps a recipe in your favourites, and you can copy a version into your own “Our version”.</p>
      </header>
      <section className={`${card} grid gap-1 p-2`} aria-label="Recipes">
        <h2 className="px-3 pt-2 font-display text-xl font-semibold">Recipes ({recipes.length})</h2>
        {recipes.length === 0 && <p className="p-3 text-muted">Nothing added yet.</p>}
        {recipes.map((r) => (
          <div key={r.id} className="flex items-center gap-2 rounded-2xl px-3 hover:bg-t-grey">
            <Link href={recipeHref(r)} className="grid min-h-11 flex-1 content-center py-1">
              <span className="font-medium">{r.title}</span>
              <span className="text-xs text-muted">{cap(r.type)} · {r.cuisine} · {r.prepMinutes} min</span>
            </Link>
            {!own && <FavouriteButton recipeId={r.id} on={favs.has(r.id)} shareToken={token} />}
          </div>
        ))}
      </section>
      {versions.length > 0 && (
        <section className={`${card} grid gap-1 p-2`} aria-label="Our versions">
          <h2 className="px-3 pt-2 font-display text-xl font-semibold">Their “Our version” changes ({versions.length})</h2>
          {versions.map((v) => (
            <div key={v.id} className="flex flex-wrap items-center gap-2 rounded-2xl px-3 py-2 hover:bg-t-grey">
              <Link href={recipeHref(v)} className="grid min-h-11 flex-1 content-center">
                <span className="font-medium">{v.title}</span>
                {v.note && <span className="text-xs text-muted">Note: {v.note}</span>}
              </Link>
              {!own && (mine.has(v.id)
                ? <span className="text-sm text-muted">You have your own version</span>
                : <ActionForm action={copyVersionAction.bind(null, token, v.id)}><Submit className={btnOutline}>Copy to my versions</Submit></ActionForm>)}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
