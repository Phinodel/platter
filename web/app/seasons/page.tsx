import Link from "next/link";
import { getFamily, getSeasonalNow, getSeasonTable } from "@/lib/server/queries";
import { requireViewer } from "@/lib/server/session";
import { monthOf, todayParis } from "@/lib/domain/dates";
import { card, chip, h2, tint } from "@/components/ui";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const metadata = {
  title: "Seasonal calendar",
  description: "What fruit and vegetables are in season month by month in France, Belgium and the UK. Cook what is at its best and cheapest.",
  openGraph: { title: "Seasonal produce calendar · Platter", description: "Fruit and vegetables in season, month by month." },
};

export default async function SeasonsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const viewer = await requireViewer();
  const fam = await getFamily(viewer.familyId);
  const m = Number(sp.m) >= 1 && Number(sp.m) <= 12 ? Number(sp.m) : monthOf(todayParis());
  const [inSeason, all] = await Promise.all([
    getSeasonalNow(fam.countryCode, m),
    getSeasonTable(fam.countryCode).then((rows) => rows.toSorted((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))),
  ]);
  const prev = m === 1 ? 12 : m - 1;
  const next = m === 12 ? 1 : m + 1;

  return (
    <div className="grid gap-6">
      <header>
        <p className="text-sm text-muted">France</p>
        <h1 className="font-display text-3xl font-semibold">In season in {MONTHS[m - 1]}</h1>
      </header>
      <nav className="flex flex-wrap gap-2" aria-label="Months">
        {MONTHS.map((name, i) => (
          <Link key={name} href={`/seasons?m=${i + 1}`} aria-current={i + 1 === m ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-full px-3.5 py-2 text-sm ${i + 1 === m ? "bg-olive text-on-olive" : "border border-line bg-card text-muted"}`}>{name}</Link>
        ))}
      </nav>
      <p className="text-sm text-muted"><Link href={`/seasons?m=${prev}`} className="underline">← {MONTHS[prev - 1]}</Link> · <Link href={`/seasons?m=${next}`} className="underline">{MONTHS[next - 1]} →</Link></p>
      <section className={`${card} grid gap-3`} aria-labelledby="now">
        <h2 id="now" className={h2}>{inSeason.length} in season</h2>
        <div className="flex flex-wrap gap-2">
          {inSeason.map((s) => (
            <span key={s.name} className={`${chip} ${s.arrived ? tint.sage : "bg-card border border-line"}`}>
              {s.name}{s.arrived && <span>· just arrived</span>}{s.leaving && <span className="text-muted">· leaving soon</span>}
            </span>
          ))}
        </div>
      </section>
      <section className={`${card} overflow-x-auto`} aria-labelledby="cal">
        <h2 id="cal" className={`${h2} mb-3`}>Full calendar</h2>
        <table className="w-full min-w-[640px] text-sm">
          <thead><tr className="text-left text-muted"><th className="py-2 pr-3 font-normal">Produce</th>{MONTHS.map((x) => <th key={x} className="px-1 text-center font-normal">{x}</th>)}</tr></thead>
          <tbody>
            {all.map((p) => (
              <tr key={p.name} className="border-t border-line">
                <td className="py-2 pr-3 capitalize">{p.name}</td>
                {MONTHS.map((_, i) => (
                  <td key={i} className="px-1 py-1.5 text-center">
                    <span className={`block h-3 rounded-full ${p.months.includes(i + 1) ? (i + 1 === m ? "bg-olive" : "bg-dot-sage") : "bg-t-grey"}`} aria-label={p.months.includes(i + 1) ? "in season" : "out of season"} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
