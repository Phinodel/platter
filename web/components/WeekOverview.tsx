import { chip, tint } from "@/components/ui";
import type { Evening } from "@/lib/domain/week";

// The evenings at a glance: what is eaten, whether batch dishes are still safe, and protein against each goal.
export function WeekOverview({ evenings, unassigned, fishNote }: { evenings: Evening[]; unassigned: number; fishNote: string | null }) {
  const anyDish = evenings.some((e) => e.dishes.length > 0);
  return (
    <section className="grid gap-3 border-t border-line pt-4" aria-labelledby="evenings">
      <h3 id="evenings" className="text-sm font-medium">The week at a glance</h3>
      {!anyDish && <p className="text-sm text-muted">Pick the evenings under each dish (“Eaten on”) and they appear here.</p>}
      <ol className="grid gap-2">
        {evenings.map((e) => (
          <li key={e.offset} className="grid gap-1 rounded-2xl bg-t-grey px-3 py-2 text-sm">
            <p className="flex items-baseline justify-between gap-2"><strong className="font-medium">{e.label}</strong><span className="text-xs text-muted">{e.date}</span></p>
            {e.dishes.length === 0 ? <p className="text-xs text-muted">Nothing planned</p> : (
              <ul className="grid gap-1">
                {e.dishes.map((d) => (
                  <li key={d.entryId} className="grid gap-0.5">
                    <span className="flex items-center gap-2"><span className={`size-2 shrink-0 rounded-full ${d.kind === "batch" ? "bg-dot-orange" : "bg-dot-blue"}`} aria-hidden /><span className="min-w-0 truncate">{d.title}</span></span>
                    {d.warning && <span className={`${chip} ${tint.pink} w-fit`}>{d.warning}</span>}
                  </li>
                ))}
              </ul>
            )}
            {e.protein.map((p) => {
              const total = p.dinner + p.other;
              return (
                <p key={p.name} className="text-xs text-muted">
                  {p.name}: ≈{total} g of {p.target} g protein{p.guessed && e.dishes.length ? " (some dishes have no estimate)" : ""}
                  <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-card" aria-hidden><span className="block h-full bg-dot-sage" style={{ width: `${Math.min(100, (total / p.target) * 100)}%` }} /></span>
                </p>
              );
            })}
          </li>
        ))}
      </ol>
      {unassigned > 0 && <p className="text-xs text-muted">{unassigned} {unassigned === 1 ? "meal has" : "meals have"} no evening yet.</p>}
      {fishNote && <p className="text-xs text-muted">{fishNote}</p>}
      {evenings.some((e) => e.protein.length > 0) && <p className="text-xs text-muted">Protein figures are rough estimates from typical ingredient values.</p>}
    </section>
  );
}
