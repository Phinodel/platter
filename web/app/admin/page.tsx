import Link from "next/link";
import { Submit } from "@/components/Submit";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/server/admin";
import { dismissReports, setRecipeHidden } from "@/app/actions/reports";
import { archiveRecipeFromAdmin } from "@/app/actions/recipes";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmButton } from "@/components/ConfirmButton";
import { btnOutline, btnPrimary, card, chip, tint } from "@/components/ui";

export const metadata = { title: "Reports", robots: { index: false, follow: false } };

type Row = { id: string; title: string; hidden: boolean; open: number; reasons: string[]; notes: (string | null)[] };

export default async function AdminPage() {
  await requireAdmin();
  const res = await db.execute(sql`
    select r.id, r.title, r.hidden_at is not null as hidden, count(rep.id)::int as open,
           array_agg(rep.reason order by rep.created_at) as reasons, array_agg(rep.note order by rep.created_at) as notes
    from recipes r join recipe_reports rep on rep.recipe_id = r.id and rep.resolved_at is null
    group by r.id order by open desc, r.title`);
  const rows = res.rows as Row[];
  return (
    <div className="grid max-w-3xl gap-6">
      <h1 className="font-display text-3xl font-semibold">Reported recipes</h1>
      <p className="text-sm text-muted">Three reports from different people hide a recipe on their own until you decide. Hide or show it, keep it and clear the reports, or delete it for everyone.</p>
      {rows.length === 0 && <p className="text-muted">Nothing waiting. The library is behaving.</p>}
      {rows.map((r) => (
        <section key={r.id} className={`${card} grid gap-3`}>
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/recipes/${r.id}`} className="font-medium hover:underline" title="Open the recipe">{r.title}</Link>
            <span className={`${chip} ${tint.pink}`}>{r.open} {r.open === 1 ? "report" : "reports"}</span>
            {r.hidden && <span className={`${chip} ${tint.grey}`}>Hidden</span>}
          </div>
          <ul className="grid gap-1 text-sm text-muted">
            {r.reasons.map((reason, i) => <li key={i}><strong className="font-medium text-ink">{reason}</strong>{r.notes[i] ? `: ${r.notes[i]}` : ""}</li>)}
          </ul>
          <div className="flex flex-wrap gap-2">
            <form action={setRecipeHidden.bind(null, r.id, !r.hidden)}><Submit className={r.hidden ? btnPrimary : btnOutline}>{r.hidden ? "Show again and clear reports" : "Hide recipe"}</Submit></form>
            <form action={dismissReports.bind(null, r.id)}><Submit className={btnOutline}>Keep it (dismiss reports)</Submit></form>
            <ActionForm action={archiveRecipeFromAdmin.bind(null, r.id)}>
              <ConfirmButton message="Delete this recipe for everyone? Only the title and ingredients are kept, so old plans still read correctly." label="Delete recipe" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-dot-pink bg-t-pink px-4 text-sm font-medium" />
            </ActionForm>
          </div>
        </section>
      ))}
    </div>
  );
}
