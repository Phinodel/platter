import { notFound, redirect } from "next/navigation";
import { Submit } from "@/components/Submit";
import { and, count, eq, lt } from "drizzle-orm";
import { db } from "@/lib/db";
import { favourites, mealPlans, recipes } from "@/lib/db/schema";
import { currentUserOrNull, requireUser } from "@/lib/server/session";
import { findFamilyByCode, familySummary } from "@/lib/server/family-ops";
import { getFamily } from "@/lib/server/queries";
import { todayParis, weekStartFor } from "@/lib/domain/dates";
import { allow } from "@/lib/server/rate-limit";
import { joinAction } from "@/app/actions/family";
import { btnPrimary, card } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";

export const metadata = { title: "Join a family", robots: { index: false, follow: false } };

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params;
  let code = raw;
  try { code = decodeURIComponent(raw); } catch { notFound(); }
  if (!(await currentUserOrNull())) redirect(`/login?next=${encodeURIComponent(`/join/${code}`)}`);
  const viewer = await requireUser();
  if (!(await allow(`invite:${viewer.userId}`, 20, 3600))) return <p className="text-muted">Too many tries. Wait a little and try again.</p>;
  const target = await findFamilyByCode(code);
  if (!target) notFound();
  if (target.id === viewer.familyId) redirect("/family");

  const mine = await getFamily(viewer.familyId);
  const thisWeek = weekStartFor(todayParis(), mine.weekStartDay);
  const [[rec], [fav], [past], summary] = await Promise.all([
    db.select({ n: count() }).from(recipes).where(and(eq(recipes.ownerFamilyId, viewer.familyId), eq(recipes.createdBy, viewer.userId))),
    db.select({ n: count() }).from(favourites).where(eq(favourites.userId, viewer.userId)),
    db.select({ n: count() }).from(mealPlans).where(and(eq(mealPlans.familyId, viewer.familyId), eq(mealPlans.createdBy, viewer.userId), lt(mealPlans.weekStart, thisWeek))),
    familySummary(target.id),
  ]);

  return (
    <div className="mx-auto grid max-w-xl gap-6">
      <section className={`${card} grid gap-4`}>
        <div>
          <p className="text-sm text-muted">You’re invited to</p>
          <h1 className="font-display text-3xl font-semibold">{target.name}</h1>
          <p className="text-sm text-muted">{summary.members} {summary.members === 1 ? "member" : "members"}</p>
        </div>
        <ActionForm action={joinAction.bind(null, target.inviteCode ?? "")} className="grid gap-4">
          <div className="grid gap-2 text-sm">
            <p className="font-medium">What comes with you</p>
            <ul className="grid gap-1 text-muted">
              <li>Once accepted, your recipes ({Number(rec.n)}) and your “Our version” edits</li>
              <li>Your favourites ({Number(fav.n)}), which stay yours</li>
              <li>Upcoming plans you created, from this week on</li>
            </ul>
          </div>
          <label className="flex min-h-11 items-start gap-3 rounded-2xl border border-line p-3 text-sm">
            <input type="checkbox" name="history" className="mt-1 size-5 accent-[var(--olive)]" />
            <span>Bring my past meal plans too ({Number(past.n)} so far). Unticked, they stay behind in your old family (and are deleted with it if you are its only member).</span>
          </label>
          <p className="text-xs text-muted">If you are the only one in your current family, it is closed and its data moves with you.</p>
          <p className="text-xs text-muted">A member of {target.name} has to accept you first. Until then nothing changes for you, and nothing moves.</p>
          <Submit className={`${btnPrimary} justify-self-start`}>Ask to join</Submit>
        </ActionForm>
      </section>
    </div>
  );
}
