"use client";
import { dietShort } from "@/lib/domain/lists";
import { startTransition, useOptimistic, useRef, useState } from "react";
import { attempt } from "@/components/Toaster";
import { Submit } from "@/components/Submit";
import { Check, Package, Trash2 } from "lucide-react";
import { addManualItem, removeManualItem, toggleLine, toggleManual } from "@/app/actions/plan";
import { togglePantryAction } from "@/app/actions/diet";
import { IconButton } from "@/components/IconButton";
import { ShopCopy } from "@/components/ShopCopy";
import { btnOutline, card, chip, h2, input, label, tint } from "@/components/ui";

export type ShopRow = { key: string; ingredientId: string; baseUnit: string | null; name: string; qty: string; forNames: string[]; tag?: string; checked: boolean; pantry: boolean; category: string };
export type ManualRow = { id: string; label: string; category: string; checked: boolean; routine: boolean };
type State = { lines: ShopRow[]; manual: ManualRow[] };
type Change =
  | { t: "line"; key: string } | { t: "manual"; id: string } | { t: "add"; row: ManualRow } | { t: "remove"; id: string }
  | { t: "pantry"; ingredientId: string; on: boolean };

const reduce = (s: State, c: Change): State => {
  switch (c.t) {
    case "line": return { ...s, lines: s.lines.map((l) => (l.key === c.key ? { ...l, checked: !l.checked } : l)) };
    case "manual": return { ...s, manual: s.manual.map((m) => (m.id === c.id ? { ...m, checked: !m.checked } : m)) };
    case "add": return { ...s, manual: [...s.manual, c.row] };
    case "remove": return { ...s, manual: s.manual.filter((m) => m.id !== c.id) };
    case "pantry": return { ...s, lines: s.lines.map((l) => (l.ingredientId === c.ingredientId ? { ...l, pantry: c.on } : l)) };
  }
};

// Ticked rows fade and sink; what is still to buy stays bold and on top.
const Box = ({ on }: { on: boolean }) => (
  <span className={`grid size-6 shrink-0 place-items-center rounded-md border-2 ${on ? "border-line bg-t-grey text-muted" : "border-ink/50 bg-card"}`} aria-hidden>{on && <Check className="size-4" />}</span>
);

export function ShoppingList({ week, subtitle, categories, lines, manual, sections }: {
  week: string; subtitle: string; categories: string[]; lines: ShopRow[]; manual: ManualRow[]; sections: readonly string[];
}) {
  const [state, change] = useOptimistic<State, Change>({ lines, manual }, reduce);
  const tmp = useRef(0);

  // Show the change straight away, save in the background. If saving fails the optimistic change rolls back and a message says why.
  const run = (c: Change, save: () => Promise<unknown>, failure: string) =>
    startTransition(async () => {
      change(c);
      await attempt(save, failure);
    });

  const add = (text: string, category: string) => {
    const label = text.trim();
    if (!label) return;
    const fd = new FormData();
    fd.set("label", label); fd.set("category", category);
    run({ t: "add", row: { id: `tmp-${++tmp.current}`, label, category, checked: false, routine: false } }, () => addManualItem(week, fd), `Couldn’t add “${label}”. Please try again.`);
  };

  const main = state.lines.filter((l) => !l.pantry);
  const pantryLines = state.lines.filter((l) => l.pantry);
  const total = main.length + state.manual.length;
  const done = main.filter((l) => l.checked).length + state.manual.filter((m) => m.checked).length;
  const cats = categories.concat(state.manual.map((m) => m.category).filter((c) => !categories.includes(c)));
  const copyText = cats.map((c) => {
    const rows = [
      ...main.filter((l) => l.category === c).map((l) => `${l.checked ? "[x]" : "[ ]"} ${l.qty} ${l.name}${l.forNames.length ? ` (${dietShort(l.tag)} alternative)` : ""}`.replace(/\s+/g, " ").trim()),
      ...state.manual.filter((m) => m.category === c).map((m) => `${m.checked ? "[x]" : "[ ]"} ${m.label}`),
    ];
    return rows.length ? `${c[0].toUpperCase()}${c.slice(1)}\n${rows.join("\n")}` : "";
  }).filter(Boolean).join("\n\n");

  const row = (l: ShopRow) => (
    <li key={l.key} className={`flex min-h-11 items-center gap-2 ${l.checked ? "opacity-55" : ""}`}>
      <button type="button" className="flex min-h-11 flex-1 items-center gap-3 text-left" aria-pressed={l.checked}
        onClick={() => run({ t: "line", key: l.key }, () => toggleLine(week, l.ingredientId, l.baseUnit), `Couldn’t save “${l.name}”. It’s back on the list.`)}>
        <Box on={l.checked} />
        <span className={`flex-1 ${l.checked ? "text-muted line-through" : "font-medium"}`}>{l.name}</span>
        {l.forNames.length > 0 && <span className={`${chip} ${tint.sage}`} title={`${l.tag ?? "Diet"}, for ${l.forNames.join(", ")}`} aria-label={`${l.tag ?? "Diet"}, for ${l.forNames.join(", ")}`}>{dietShort(l.tag)} alternative</span>}
        <span className={`text-sm ${l.checked ? "text-muted" : "text-ink"}`}>{l.qty}</span>
      </button>
      <button type="button" title={l.pantry ? "Stop treating this as a pantry staple" : "Always in the cupboard: moves it out of the main list"}
        className="inline-flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-card px-3 text-xs text-ink transition hover:bg-t-orange"
        onClick={() => run({ t: "pantry", ingredientId: l.ingredientId, on: !l.pantry }, () => togglePantryAction(l.ingredientId), "Couldn’t update your pantry. Please try again.")}>
        <Package className="size-3.5" aria-hidden />{l.pantry ? "Remove from pantry" : "Pantry staple"}
      </button>
    </li>
  );

  const byState = <T extends { checked: boolean }>(a: T, b: T) => Number(a.checked) - Number(b.checked);

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">{subtitle}</p>
          <h1 className="font-display text-3xl font-semibold">Shopping list</h1>
        </div>
        <div className="flex w-full max-w-md items-center gap-3">
          <div className="grid flex-1 gap-1.5">
            <p className="text-sm text-muted">{done} of {total} in the basket</p>
            <div className="h-2 overflow-hidden rounded-full bg-t-grey" aria-hidden><div className="h-full bg-dot-sage transition-[width]" style={{ width: `${total ? (done / total) * 100 : 0}%` }} /></div>
          </div>
          <ShopCopy text={copyText} />
        </div>
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        {cats.map((c) => {
          const catLines = main.filter((l) => l.category === c).toSorted(byState);
          const catManual = state.manual.filter((m) => m.category === c).toSorted(byState);
          const left = catLines.filter((l) => !l.checked).length + catManual.filter((m) => !m.checked).length;
          return (
            <section key={c} className={`${card} grid content-start gap-2 p-4`} aria-labelledby={`cat-${c}`}>
              <h2 id={`cat-${c}`} className={`${h2} flex items-center justify-between text-base`}><span className="capitalize">{c}</span><span className="text-sm font-normal text-muted">{left} left</span></h2>
              <ul className="grid gap-1">
                {catLines.map(row)}
                {catManual.map((m) => (
                  <li key={m.id} className={`flex min-h-11 items-center gap-2 ${m.checked ? "opacity-55" : ""}`}>
                    <button type="button" className="flex min-h-11 flex-1 items-center gap-3 text-left" aria-pressed={m.checked} disabled={m.id.startsWith("tmp-")}
                      onClick={() => run({ t: "manual", id: m.id }, () => toggleManual(m.id), `Couldn’t save “${m.label}”. It’s back on the list.`)}>
                      <Box on={m.checked} />
                      <span className={`flex-1 ${m.checked ? "text-muted line-through" : "font-medium"}`}>{m.label}</span>
                    </button>
                    {!m.routine && (
                      <IconButton type="button" tip="Remove item" aria-label={`Remove ${m.label}`} className="text-muted" disabled={m.id.startsWith("tmp-")}
                        onClick={() => run({ t: "remove", id: m.id }, () => removeManualItem(m.id), `Couldn’t remove “${m.label}”. It’s back on the list.`)}><Trash2 className="size-4" aria-hidden /></IconButton>
                    )}
                  </li>
                ))}
              </ul>
              <AddRow category={c} onAdd={add} aria={`Add an item to ${c}`} />
            </section>
          );
        })}
      </div>

      <ElsewhereForm sections={sections} onAdd={add} />

      {pantryLines.length > 0 && (
        <details className={`${card} p-4`}>
          <summary className="text-sm font-medium">Pantry staples ({pantryLines.length})</summary>
          <ul className="mt-3 grid gap-1">{pantryLines.toSorted(byState).map(row)}</ul>
        </details>
      )}

    </div>
  );
}

function AddRow({ category, onAdd, aria }: { category: string; onAdd: (text: string, category: string) => void; aria: string }) {
  const [text, setText] = useState("");
  return (
    <form className="flex gap-2 pt-1" onSubmit={(e) => { e.preventDefault(); onAdd(text, category); setText(""); }}>
      <input value={text} onChange={(e) => setText(e.target.value)} required maxLength={120} placeholder="Add an item" aria-label={aria} className={input} />
      <Submit className={btnOutline}>Add</Submit>
    </form>
  );
}

function ElsewhereForm({ sections, onAdd }: { sections: readonly string[]; onAdd: (text: string, category: string) => void }) {
  const [text, setText] = useState("");
  const [cat, setCat] = useState("other");
  return (
    <form className={`${card} grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end`} onSubmit={(e) => { e.preventDefault(); onAdd(text, cat); setText(""); }}>
      <label className={label}>Something else
        <input value={text} onChange={(e) => setText(e.target.value)} required maxLength={120} className={input} placeholder="Bin bags, kitchen roll…" />
      </label>
      <label className={label}>Section
        <select value={cat} onChange={(e) => setCat(e.target.value)} className={input}>{sections.map((c) => <option key={c} value={c}>{c}</option>)}</select>
      </label>
      <Submit className={btnOutline}>Add item</Submit>
    </form>
  );
}
