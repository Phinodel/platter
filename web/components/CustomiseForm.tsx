"use client";
import { useState, useTransition } from "react";
import { Submit } from "@/components/Submit";
import { attempt } from "@/components/Toaster";
import { Plus } from "lucide-react";
import { UNITS, INGREDIENT_CATEGORIES } from "@/lib/domain/lists";
import { saveCustomisation } from "@/app/actions/recipes";
import { btnOutline, btnPrimary, card, input, label } from "@/components/ui";

export type CustRow = { key: string; name: string; quantity: string; unit: string; kept: boolean; isBase: boolean; category: string; baseLabel: string };

export function CustomiseForm({ recipeId, initialRows, initialNote, names }: { recipeId: string; initialRows: CustRow[]; initialNote: string; names: string[] }) {
  const [rows, setRows] = useState<CustRow[]>(initialRows);
  const [note, setNote] = useState(initialNote);
  const [pending, start] = useTransition();
  const patch = (key: string, p: Partial<CustRow>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)));

  function save() {
    const body = JSON.stringify({
      ingredients: rows.filter((r) => r.kept && r.name.trim()).map((r) => ({
        name: r.name.trim(),
        quantity: r.quantity === "" ? null : Number(r.quantity.replace(",", ".")),
        unit: r.unit || null,
        note: null,
        category: r.category || "other",
      })),
    });
    start(async () => { await attempt(() => saveCustomisation(recipeId, body, note), "Couldn’t save your version. Please try again."); });
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} className="grid gap-6">
      <section className={`${card} grid gap-3`} aria-labelledby="cust-ings">
        <h2 id="cust-ings" className="font-display text-lg font-semibold">Ingredients</h2>
        <p className="text-sm text-muted">Tweak a quantity, untick to drop something, or add your own touch. Only your family sees it.</p>
        <datalist id="cust-names">{names.map((n) => <option key={n} value={n} />)}</datalist>
        {rows.map((r) => (
          <div key={r.key} className={`grid grid-cols-[auto_1fr_5rem_6rem] items-center gap-2 ${r.kept ? "" : "opacity-50"}`}>
            <input type="checkbox" checked={r.kept} onChange={(e) => patch(r.key, { kept: e.target.checked })} aria-label={`Keep ${r.name}`} className="size-5 accent-[var(--olive)]" />
            {r.isBase ? (
              <span className={`min-w-0 truncate ${r.kept ? "" : "line-through"}`} title={r.baseLabel}>{r.name}</span>
            ) : (
              <input list="cust-names" value={r.name} onChange={(e) => patch(r.key, { name: e.target.value })} placeholder="Ingredient" aria-label="Added ingredient" className={input} />
            )}
            <input inputMode="decimal" value={r.quantity} onChange={(e) => patch(r.key, { quantity: e.target.value })} aria-label={`Quantity for ${r.name || "new ingredient"}`} className={input} />
            <select value={r.unit} onChange={(e) => patch(r.key, { unit: e.target.value })} aria-label={`Unit for ${r.name || "new ingredient"}`} className={input}>
              <option value="">—</option>{UNITS.map((u) => <option key={u}>{u}</option>)}
            </select>
            {!r.isBase && (
              <select value={r.category} onChange={(e) => patch(r.key, { category: e.target.value })} aria-label="Category" className={`${input} col-span-4`}>
                {INGREDIENT_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            )}
          </div>
        ))}
        <button type="button" className={`${btnOutline} justify-self-start`} onClick={() => setRows((rs) => [...rs, { key: crypto.randomUUID(), name: "", quantity: "", unit: "", kept: true, isBase: false, category: "other", baseLabel: "" }])}>
          <Plus className="size-4" aria-hidden />Add an ingredient
        </button>
      </section>
      <section className={`${card} grid gap-2`}>
        <label className={label}>Our note (e.g. “bake 5 min less”)<textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} className={`${input} h-auto py-2`} /></label>
      </section>
      <div className="flex gap-3">
        <Submit className={btnPrimary} pending={pending}>Save our version</Submit>
      </div>
    </form>
  );
}
