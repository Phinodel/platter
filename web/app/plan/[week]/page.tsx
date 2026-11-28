import Link from "next/link";
import { Submit } from "@/components/Submit";
import { notFound, redirect } from "next/navigation";
import { getFamily, getFamilyProfiles, getMembers, getPlan, getPlanEntries, loadRecipeCards, type RecipeCard } from "@/lib/server/queries";
import { peopleCount } from "@/lib/domain/plan";
import { listComments, planApprovers, weekGoal } from "@/lib/server/plan-ops";
import { requireViewer } from "@/lib/server/session";
import { addDays, isIsoDay, weekLabel, weekStartFor } from "@/lib/domain/dates";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Popover } from "@/components/Popover";
import { PLAN_FULL, PLAN_MAX_MEALS, PLAN_WARNING, planState } from "@/lib/domain/limits";
import { approveAction, commentAction, suggestAction, saveOptions, sharePlanAction } from "@/app/actions/plan";
import { CUISINES_SORTED, RECIPE_TYPES_SORTED } from "@/lib/domain/lists";
import { contributionCount } from "@/lib/server/rewards";
import { VARIANTS_NEED } from "@/lib/domain/rewards";
import { WeekOverview } from "@/components/WeekOverview";
import { buildEvenings, cookOffset, dayLabel, fishNote, unassignedMeals } from "@/lib/domain/week";
import { PlanWorkspace } from "@/components/PlanWorkspace";
import { toPickerCard } from "@/lib/domain/cards";
import { FilterForm } from "@/components/FilterForm";
import { GuestNote } from "@/components/GuestNote";
import { btnOutline, btnPrimary, cap, chip, input, label, tint } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";

type SP = Record<string, string | undefined>;

function matches(r: RecipeCard, f: SP): boolean {
  if (f.type && r.type !== f.type) return false;
  if (f.cuisine && r.cuisine !== f.cuisine) return false;
  if (f.quick && r.prepMinutes > 30) return false;
  if (f.freezer && !r.freezerFriendly) return false;
  if (f.batch && !r.batchFriendly) return false;
  const terms = (f.q ?? "").split(",").map((t) => t.trim().toLowerCase()).filter(Boolean);
  return terms.every((t) => r.title.toLowerCase().includes(t) || r.ingredients.some((i) => i.name.toLowerCase().includes(t)));
}

export const metadata = { title: "Plan", robots: { index: false, follow: false } };

export default async function PlanPage({ params, searchParams }: { params: Promise<{ week: string }>; searchParams: Promise<SP> }) {
  const { week: rawWeek } = await params;
  const sp = await searchParams;
  if (!isIsoDay(rawWeek)) notFound();
  const viewer = await requireViewer();
  const fam = await getFamily(viewer.familyId);
  const week = weekStartFor(rawWeek, fam.weekStartDay);
  if (week !== rawWeek) redirect(`/plan/${week}`);

  // Everything that needs only the family goes out together; what needs the plan id follows in a second batch.
  const [plan, members, cards, goal, profiles, sharedCount] = await Promise.all([
    getPlan(viewer.familyId, week),
    getMembers(viewer.familyId),
    loadRecipeCards({ familyId: viewer.familyId, userId: viewer.userId, countryCode: fam.countryCode, weekStart: week }),
    weekGoal({ familyId: viewer.familyId, weekStart: week }, fam),
    getFamilyProfiles(viewer.familyId),
    viewer.guest ? 0 : contributionCount(viewer.userId),
  ]);
  const [entries, approvers, comments] = plan
    ? await Promise.all([getPlanEntries(plan.id), planApprovers(plan.id), listComments(plan.id)])
    : [[], [], []] as [Awaited<ReturnType<typeof getPlanEntries>>, Awaited<ReturnType<typeof planApprovers>>, Awaited<ReturnType<typeof listComments>>];
  const covered = entries.reduce((n, e) => n + e.meals, 0);
  const state = planState(covered);
  const batch = entries.filter((e) => e.kind === "batch").reduce((n, e) => n + e.meals, 0);
  const fresh = entries.filter((e) => e.kind === "fresh").reduce((n, e) => n + e.meals, 0);
  const remaining = goal - covered;
  const absent = plan?.absentMemberIds ?? [];
  const extra = plan?.extraPeople ?? 0;
  const people = peopleCount(members, { absentMemberIds: absent, extraPeople: extra });
  const familySize = profiles.length;
  const iApproved = approvers.some((a) => a.userId === viewer.userId);
  const shared = plan?.status === "shared";
  const shown = cards.filter((c) => matches(c, sp));
  const cardById = new Map(cards.map((c) => [c.id, c]));
  const evenings = buildEvenings({
    weekStart: week, cookDay: cookOffset(fam.weekStartDay, fam.batchDay),
    entries: entries.map((e) => ({ id: e.id, recipeId: e.recipeId, title: e.title, kind: e.kind, meals: e.meals, days: e.days })),
    cards: cardById,
    members: members.map((m) => ({ name: m.name, portion: Number(m.portion), proteinTarget: m.proteinTarget, proteinOther: m.proteinOther })),
  });
  const fish = fishNote(entries, cardById);
  const hasBatch = entries.some((e) => e.kind === "batch");

  const header = (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <div className="-ml-2 flex items-center gap-0.5 text-sm text-muted">
          <Link href={`/plan/${addDays(week, -7)}`} aria-label="Previous week" className="grid size-9 place-items-center rounded-full hover:bg-t-grey hover:text-ink"><ChevronLeft className="size-4" aria-hidden /></Link>
          <span>{weekLabel(week)}</span>
          <Link href={`/plan/${addDays(week, 7)}`} aria-label="Next week" className="grid size-9 place-items-center rounded-full hover:bg-t-grey hover:text-ink"><ChevronRight className="size-4" aria-hidden /></Link>
        </div>
        <h1 id="the-plan" className="font-display text-2xl font-semibold">The menu</h1>
      </div>
      <Popover summary={`${people} ${people === 1 ? "person" : "people"}`} summaryClassName={btnOutline} panelClassName="absolute right-0 z-20 mt-2 w-72 rounded-2xl border border-line bg-card p-4 shadow-[var(--shadow)]">
        <ActionForm key={`${absent.join()}-${extra}`} action={saveOptions.bind(null, week)} className="grid gap-3">
          <p className="text-sm font-medium">Who’s at the table this week?</p>
          {members.length === 0 && <p className="text-sm text-muted">Add your household on the Family page.</p>}
          {members.map((m) => (
            <label key={m.id} className="flex min-h-11 items-center gap-3">
              <input type="checkbox" name="absent" value={m.id} defaultChecked={absent.includes(m.id)} className="size-5 accent-[var(--olive)]" />
              <span>{m.name} is away</span>
            </label>
          ))}
          <label className={label}>Extra guests (staying over)
            <select name="extraPeople" defaultValue={String(extra)} className={input}>{[0, 1, 2, 3, 4].map((n) => <option key={n} value={n}>{n === 0 ? "None" : `+${n}`}</option>)}</select>
          </label>
          <Submit className={btnPrimary}>Save</Submit>
        </ActionForm>
      </Popover>
    </div>
  );

  const footer = (
    <>
      {state === "warn" && <p role="status" className="rounded-xl bg-t-warn px-3 py-2 text-sm">{PLAN_WARNING}</p>}
      {state === "full" && <p role="status" className="rounded-xl bg-t-warn px-3 py-2 text-sm">{PLAN_FULL} {PLAN_WARNING}</p>}
      <p role="status" className="text-sm text-muted">Batch: {batch} · Fresh: {fresh} · {covered} {covered === 1 ? "meal" : "meals"} planned (max {PLAN_MAX_MEALS}){fam.weeklyMealTarget ? ` · ${Math.min(covered, fam.weeklyMealTarget)} of ${fam.weeklyMealTarget} covered` : ""}</p>
      <div className="flex flex-wrap items-center gap-2">
        {remaining > 0 && state !== "full"
          ? <ActionForm action={suggestAction.bind(null, week)}><Submit className={btnPrimary}>Add suggestions<span className="text-xs font-normal opacity-80">· {remaining} to go</span></Submit></ActionForm>
          : <button className={btnPrimary} disabled>{state === "full" ? "Plan is full" : "All meals planned"}</button>}
        {!viewer.guest && familySize > 1 && !shared && <ActionForm action={sharePlanAction.bind(null, week)}><Submit className={btnOutline}>Share with family</Submit></ActionForm>}
        {shared && <span className={`${chip} ${tint.sage}`}>Shared{approvers.length ? ` · ${approvers.map((a) => a.name).join(", ")} approved` : ""}</span>}
        {!viewer.guest && plan && <ActionForm action={approveAction.bind(null, week)}><Submit className={btnOutline} aria-pressed={iApproved}>{iApproved ? "Approved ✓" : "Approve"}</Submit></ActionForm>}
      </div>
      {viewer.guest && <GuestNote text="Sign up to share, approve and chat about plans together." />}
      {plan && !viewer.guest && (
        <div className="grid gap-3 border-t border-line pt-4" aria-labelledby="comments">
          <h3 id="comments" className="text-sm font-medium">Comments</h3>
          {comments.length === 0 && <p className="text-sm text-muted">No comments yet. Be the first!</p>}
          <ul className="grid gap-2">
            {comments.map((c) => (
              <li key={c.id} className="rounded-2xl bg-t-grey px-3 py-2 text-sm"><span className="font-medium">{c.name}</span>: {c.body}</li>
            ))}
          </ul>
          <ActionForm action={commentAction.bind(null, week)} className="flex gap-2">
            <input name="body" required maxLength={1000} placeholder="Add a comment" aria-label="Comment" className={input} />
            <Submit className={btnOutline}>Post</Submit>
          </ActionForm>
        </div>
      )}
      <WeekOverview evenings={evenings} unassigned={unassignedMeals(entries)} fishNote={fam.fishOnTheDay ? fish.note : null} />
      <div className="flex flex-wrap gap-2">
        <Link href={`/plan/${week}/shopping`} className={btnPrimary}>Shopping list</Link>
        {hasBatch && !viewer.guest && <Link href={`/plan/${week}/session`} className={btnOutline}>Batch session order</Link>}
      </div>
    </>
  );

  const empty = (
    <div className="grid gap-3 rounded-2xl border border-dashed border-line p-4 text-sm" aria-labelledby="tips-title">
      <h3 id="tips-title" className="font-medium">Not sure where to start?</h3>
      <p className="text-muted">A good first week: <strong className="font-medium text-ink">2 batch dishes cooked for 3 meals each</strong> plus <strong className="font-medium text-ink">2 quick fresh meals</strong> (8 meals). Hit “Add suggestions” for exactly that, then tweak to taste.</p>
      <ul className="grid list-disc gap-1.5 pl-5 text-muted">
        <li>Batch the freezer-friendly ones: soups, stews, curries, chilli, bakes.</li>
        <li>Repeat a batch dish for every meal it covers, so the portions and the shopping list add up.</li>
        <li>Fridge leftovers keep about 3 days, so freeze the rest in single portions.</li>
        <li>Keep fresh meals under 30 minutes for the end of the week.</li>
        <li>Pick dishes that share vegetables (one leek, two dishes) for less waste.</li>
      </ul>
      <p className="text-xs text-muted">Tips from <a className="underline" href="https://safefood.net/how-to/batch-cooking" target="_blank" rel="noopener noreferrer">safefood</a> and <a className="underline" href="https://www.marksandspencer.com/food/content/how-to-batch-cook" target="_blank" rel="noopener noreferrer">M&amp;S</a>.</p>
    </div>
  );

  const filters = (
    <FilterForm className="grid gap-3 rounded-[22px] border border-line bg-card p-4">
      <div className="flex gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Search a dish or ingredient: leek, potato…" className={input} aria-label="Search" />
        <Submit className={btnPrimary}>Search</Submit>
      </div>
      <div className="grid gap-3">
        <div className="grid grid-cols-2 gap-3">
        <select name="type" defaultValue={sp.type ?? ""} className={input} aria-label="Type"><option value="">All types</option>{RECIPE_TYPES_SORTED.map((t) => <option key={t} value={t}>{cap(t)}</option>)}</select>
        <select name="cuisine" defaultValue={sp.cuisine ?? ""} className={input} aria-label="Cuisine"><option value="">All cuisines</option>{CUISINES_SORTED.map((t) => <option key={t}>{t}</option>)}</select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-card px-4 text-sm has-[:checked]:bg-t-olive"><input type="checkbox" name="quick" value="1" defaultChecked={!!sp.quick} className="size-5 accent-[var(--olive)]" />Quick (≤30 min)</label>
          <label className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-card px-4 text-sm has-[:checked]:bg-t-olive"><input type="checkbox" name="freezer" value="1" defaultChecked={!!sp.freezer} className="size-5 accent-[var(--olive)]" />Freezer-friendly</label>
          <label className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-card px-4 text-sm has-[:checked]:bg-t-olive"><input type="checkbox" name="batch" value="1" defaultChecked={!!sp.batch} className="size-5 accent-[var(--olive)]" />Batch-cook friendly</label>
        </div>
      </div>
      <div className="flex gap-2">
        <Link href={`/plan/${week}`} className={btnOutline}>Clear</Link>
      </div>
    </FilterForm>
  );

  return (
    <PlanWorkspace
      week={week}
      empty={empty}
      dayLabels={Array.from({ length: 7 }, (_, d) => dayLabel(week, d))}
      showVersions={sharedCount >= VARIANTS_NEED}
      entries={entries}
      cards={shown.map(toPickerCard)}
      header={header}
      footer={footer}
      filters={filters}
    />
  );
}
