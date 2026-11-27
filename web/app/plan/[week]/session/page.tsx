import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/server/session";
import { getFamily, getPlan, getPlanEntries, loadRecipeCards } from "@/lib/server/queries";
import { isIsoDay, weekLabel, weekStartFor } from "@/lib/domain/dates";
import { clock, scheduleSession } from "@/lib/domain/session";
import { btnOutline, card, chip, h2, tint } from "@/components/ui";

export const metadata = { title: "Batch session", robots: { index: false, follow: false } };

export default async function SessionPage({ params }: { params: Promise<{ week: string }> }) {
  const { week: raw } = await params;
  if (!isIsoDay(raw)) notFound();
  const viewer = await requireUser();
  const fam = await getFamily(viewer.familyId);
  const week = weekStartFor(raw, fam.weekStartDay);
  if (week !== raw) redirect(`/plan/${week}/session`);
  const plan = await getPlan(viewer.familyId, week);
  const entries = plan ? await getPlanEntries(plan.id) : [];
  const cards = new Map((await loadRecipeCards({ familyId: viewer.familyId, userId: viewer.userId, countryCode: fam.countryCode, weekStart: week })).map((c) => [c.id, c]));
  const batch = entries.filter((e) => e.kind === "batch");
  const { items, endsAt } = scheduleSession(
    batch.map((e) => ({ id: e.id, title: e.title, minutes: cards.get(e.recipeId)?.prepMinutes || 30, cookWith: cards.get(e.recipeId)?.cookWith ?? [] })),
    { burners: fam.burners, maxParallel: fam.maxParallel, extras: fam.kitchenExtras },
    fam.batchStartMinutes,
  );
  const recipeOf = new Map(batch.map((e) => [e.id, e.recipeId]));
  return (
    <div className="grid max-w-3xl gap-6">
      <div>
        <p className="text-sm text-muted">{weekLabel(week)}</p>
        <h1 className="font-display text-3xl font-semibold">Batch session order</h1>
        <p className="text-sm text-muted">Starts at {clock(fam.batchStartMinutes)} with {fam.burners} burners and at most {fam.maxParallel} dishes at once. Change this under <Link href="/family" className="underline">Family &amp; household</Link>.</p>
      </div>
      {items.length === 0 ? (
        <section className={`${card} grid gap-3`}>
          <p className="text-muted">No batch dishes in this week’s plan yet.</p>
          <Link href={`/plan/${week}`} className={`${btnOutline} justify-self-start`}>Back to the plan</Link>
        </section>
      ) : (
        <section className={`${card} grid gap-4`} aria-labelledby="order">
          <h2 id="order" className={h2}>In this order</h2>
          <ol className="grid gap-2">
            {items.map((i) => (
              <li key={i.id} className="grid gap-1 rounded-2xl bg-t-grey px-4 py-3 text-sm">
                <p className="flex flex-wrap items-baseline justify-between gap-2">
                  <Link href={`/recipes/${recipeOf.get(i.id)}?from=${encodeURIComponent(`/plan/${week}`)}`} className="font-medium hover:underline">{i.title}</Link>
                  <span className="tabular-nums text-muted">{clock(i.start)} to {clock(i.end)}</span>
                </p>
                <p className="flex flex-wrap gap-2"><span className={`${chip} ${tint.orange}`}>on the {i.resource}</span></p>
                {i.note && <p className="text-xs text-muted">{i.note}</p>}
              </li>
            ))}
          </ol>
          <p className="text-sm text-muted">Everything should be off the heat around {clock(endsAt)}. Then cool the dishes quickly, label each one with its name and the date, and put them in the fridge or freezer. Fish is not part of this: cook it on the day you eat it.</p>
        </section>
      )}
    </div>
  );
}
