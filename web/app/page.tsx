import Link from "next/link";
import { Submit } from "@/components/Submit";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { getFamily, getHistory, getMembers, getPlan, getPlanEntries, getSeasonalNow, workingWeek } from "@/lib/server/queries";
import { peopleCount } from "@/lib/domain/plan";
import { requireViewer } from "@/lib/server/session";
import { db } from "@/lib/db";
import { favourites } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { monthOf, todayParis, weekLabel, weekStartFor } from "@/lib/domain/dates";
import { FavouriteButton } from "@/components/FavouriteButton";
import { rateAction } from "@/app/actions/plan";
import { planApprovers } from "@/lib/server/plan-ops";
import { btnOutline, btnPrimary, card, chip, dot, h2, tint } from "@/components/ui";
import { Meals } from "@/components/Meals";
import { Tip } from "@/components/IconButton";
import { ActionForm } from "@/components/ActionForm";

export default async function Home() {
  const viewer = await requireViewer();
  const fam = await getFamily(viewer.familyId);
  const today = todayParis();
  const week = await workingWeek(viewer.familyId, fam.weekStartDay); // the plan being worked on, same as the Plan and Shopping tabs
  const thisWeek = weekStartFor(today, fam.weekStartDay);
  const [plan, history, seasonal, favs, members] = await Promise.all([
    getPlan(viewer.familyId, week),
    getHistory(viewer.familyId, viewer.userId, thisWeek),
    getSeasonalNow(fam.countryCode, monthOf(today)),
    db.select().from(favourites).where(eq(favourites.userId, viewer.userId)),
    getMembers(viewer.familyId),
  ]);
  const [entries, approvers] = plan ? await Promise.all([getPlanEntries(plan.id), planApprovers(plan.id)]) : [[], []] as [Awaited<ReturnType<typeof getPlanEntries>>, Awaited<ReturnType<typeof planApprovers>>];
  const favSet = new Set(favs.map((f) => f.recipeId));
  const covered = entries.reduce((n, e) => n + e.meals, 0);
  const batch = entries.filter((e) => e.kind === "batch").reduce((n, e) => n + e.meals, 0);
  const fresh = entries.filter((e) => e.kind === "fresh").reduce((n, e) => n + e.meals, 0);
  const people = plan ? peopleCount(members, plan) : 0;

  return (
    <div className="grid items-start gap-6 md:grid-cols-2 lg:grid-cols-3">
      <section className={`${card} grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4 md:col-span-2 lg:col-span-1`} aria-labelledby="this-week">
        <div>
          <p className="text-sm text-muted">{weekLabel(week)}</p>
          <h1 id="this-week" className="font-display text-3xl font-semibold">{week === thisWeek ? "This week" : "Next week"}</h1>
        </div>
        {!plan || entries.length === 0 ? (
          <div className="grid gap-3">
            <p className="text-muted">{plan ? "The menu is empty. Let’s fix that." : "Nothing on the menu yet."}</p>
            <Link href={`/plan/${week}`} className={btnPrimary}>Plan the week</Link>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`${chip} ${tint.sage}`}>
                {plan.status === "shared" ? "Shared" : "Draft"}
                {approvers.length > 0 && ` · ${approvers.map((a) => a.name).join(", ")} approved`}
              </span>
              <span className="text-sm text-muted">{people} {people === 1 ? "person" : "people"} per meal</span>
            </div>
            {(["batch", "fresh"] as const).map((kind) => {
              const list = entries.filter((e) => e.kind === kind);
              if (!list.length) return null;
              return (
                <div key={kind} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
                  <p className="flex items-center gap-2 text-sm font-medium"><span className={`size-2.5 rounded-full ${kind === "batch" ? dot.orange : dot.blue}`} />{kind === "batch" ? "Batch cooking" : "Fresh meals"}</p>
                  {list.map((e) => (
                    <div key={e.id} className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 ${kind === "batch" ? tint.orange : tint.blue}`}>
                      <span className="min-w-0 flex-1 truncate">{e.title}</span>
                      <Meals count={e.meals} />
                      {!viewer.guest && <FavouriteButton recipeId={e.recipeId} on={favSet.has(e.recipeId)} />}
                    </div>
                  ))}
                </div>
              );
            })}
            <p className="text-sm text-muted">Batch: {batch} · Fresh: {fresh} · {covered} meals{fam.weeklyMealTarget ? ` · ${Math.min(covered, fam.weeklyMealTarget)} of ${fam.weeklyMealTarget} covered` : ""}</p>
            {fam.weeklyMealTarget ? (
              <div className="h-2 overflow-hidden rounded-full bg-t-grey" aria-hidden><div className="h-full bg-dot-sage" style={{ width: `${Math.min(100, (covered / fam.weeklyMealTarget) * 100)}%` }} /></div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Link href={`/plan/${week}/shopping`} className={btnPrimary}>Shopping list</Link>
              <Link href={`/plan/${week}`} className={btnOutline}>Edit plan</Link>
            </div>
          </>
        )}
      </section>

      <section className={`${card} grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3`} aria-labelledby="history">
        <h2 id="history" className={h2}>Lately on the menu</h2>
        {history.every((h) => h.entries.length === 0) && <p className="text-sm text-muted">Past weeks show up here once you have planned one.</p>}
        <ul className="grid gap-2">
          {history.filter((h) => h.entries.length > 0).map((h) => {
            const over = h.weekStart < thisWeek;
            return (
              <li key={h.weekStart} className="grid gap-1.5 border-t border-line pt-2 first:border-0 first:pt-0">
                <Link href={`/plan/${h.weekStart}`} className="text-sm text-muted hover:text-ink">{weekLabel(h.weekStart)}</Link>
                <div className="flex flex-wrap gap-2">
                  {h.entries.map((e) => (
                      <span key={e.id} className={`${chip} ${e.kind === "batch" ? tint.orange : tint.blue}`}>
                        <span className={`size-2 rounded-full ${e.kind === "batch" ? dot.orange : dot.blue}`} aria-hidden />{e.title}
                        {!viewer.guest && <FavouriteButton recipeId={e.recipeId} on={favSet.has(e.recipeId)} compact />}
                        {over && (
                          <>
                            {!viewer.guest && (<ActionForm action={rateAction.bind(null, e.id)} className="inline">
                              <input type="hidden" name="value" value={e.myRating === 1 ? 0 : 1} />
                              <Tip tip="Would make again"><Submit aria-label="Would make again" aria-pressed={e.myRating === 1} className="ml-1 inline-flex"><ThumbsUp className={`size-3.5 ${e.myRating === 1 ? "text-olive" : "text-muted"}`} aria-hidden /></Submit></Tip>
                            </ActionForm>)}
                            {!viewer.guest && (<ActionForm action={rateAction.bind(null, e.id)} className="inline">
                              <input type="hidden" name="value" value={e.myRating === -1 ? 0 : -1} />
                              <Tip tip="Would not make again"><Submit aria-label="Would not make again" aria-pressed={e.myRating === -1} className="ml-1 inline-flex"><ThumbsDown className={`size-3.5 ${e.myRating === -1 ? "text-ink" : "text-muted"}`} aria-hidden /></Submit></Tip>
                            </ActionForm>)}
                          </>
                        )}
                      </span>
                    ))}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className={`${card} grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3`} aria-labelledby="season">
        <h2 id="season" className={h2}>In season right now</h2>
        <div className="flex flex-wrap gap-2">
          {seasonal.length === 0 && <p className="text-sm text-muted">Nothing on our list this month.</p>}
          {seasonal.map((s) => (
            <span key={s.name} className={`${chip} ${s.leaving && !s.arrived ? "bg-t-warn" : tint.sage}`}>
              {s.name}
              {s.arrived && <span className="text-muted">· just arrived</span>}
              {s.leaving && <span>· leaving soon</span>}
            </span>
          ))}
        </div>
        <Link href="/seasons" className="text-sm underline">Seasonal calendar →</Link>
      </section>
    </div>
  );
}
