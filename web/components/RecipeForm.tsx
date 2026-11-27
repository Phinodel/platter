"use client";
import { IconButton } from "@/components/IconButton";
import { Submit } from "@/components/Submit";
import dynamic from "next/dynamic";
import { useState, useTransition } from "react";
import { Plus, Trash2 } from "lucide-react";
import { CONTAINS_FLAGS, COOK_METHODS, CUISINES_SORTED, INGREDIENT_CATEGORIES, RECIPE_TYPES_SORTED, UNITS } from "@/lib/domain/lists";
import { parseLine } from "@/lib/domain/ingredient-line";
import { parseCaption } from "@/lib/domain/caption-import";
import { importRecipe, saveRecipe, updateRecipeAction } from "@/app/actions/recipes";
import type { Match } from "@/lib/domain/duplicates";
import { btnOutline, btnPrimary, cap, card, input, label } from "@/components/ui";

const DuplicateDialog = dynamic(() => import("@/components/DuplicateDialog").then((m) => m.DuplicateDialog), { ssr: false });

export type FormRow = { name: string; quantity: string; unit: string; note: string; category: string; contains: string[]; optional: boolean };
export type FormState = {
  title: string; servings: string; prepMinutes: string; type: string; cuisine: string; freezerFriendly: boolean; batchFriendly: boolean;
  fridgeDays: string; sourceUrl: string; instructions: string; rows: FormRow[]; shareFullName: boolean; cookWith: string[]; handsOn: string;
};

const blankRow = (): FormRow => ({ name: "", quantity: "", unit: "", note: "", category: "other", contains: [], optional: false });

export const emptyForm: FormState = {
  title: "", servings: "4", prepMinutes: "30", type: "dinner", cuisine: "French", freezerFriendly: false, batchFriendly: false,
  fridgeDays: "", sourceUrl: "", instructions: "", rows: [blankRow()], shareFullName: false, cookWith: [], handsOn: "",
};

function toJson(f: FormState): string {
  return JSON.stringify({
    title: f.title,
    servings: Number(f.servings),
    prepMinutes: Number(f.prepMinutes || 0),
    type: f.type,
    cuisine: f.cuisine,
    freezerFriendly: f.freezerFriendly,
    batchFriendly: f.batchFriendly,
    fridgeDays: f.fridgeDays === "" ? null : Number(f.fridgeDays),
    sourceUrl: f.sourceUrl.trim(),
    shareFullName: f.shareFullName,
    cookWith: f.cookWith,
    handsOnMinutes: f.handsOn === "" ? null : Number(f.handsOn),
    instructions: f.instructions.split("\n").map((s) => s.trim()).filter(Boolean),
    ingredients: f.rows.filter((r) => r.name.trim()).map((r) => ({
      name: r.name.trim(),
      quantity: r.quantity === "" ? null : Number(r.quantity.replace(",", ".")),
      unit: r.unit || null,
      note: r.note.trim() || null,
      category: r.category || "other",
      contains: r.contains,
      optional: r.optional,
    })),
  });
}

export function RecipeForm({ mode, recipeId, initial, names, initials = "", fullName = "", canCustomise = false }: { mode: "new" | "edit"; recipeId?: string; initial?: FormState; names: string[]; initials?: string; fullName?: string; canCustomise?: boolean }) {
  const [f, setF] = useState<FormState>(initial ?? emptyForm);
  const [importUrl, setImportUrl] = useState("");
  const [paste, setPaste] = useState("");
  const [caption, setCaption] = useState("");
  const [captionLink, setCaptionLink] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [json, setJson] = useState("");
  const [pending, start] = useTransition();
  const known = new Set(names);
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }));
  const setRow = (i: number, patch: Partial<FormRow>) => setF((s) => ({ ...s, rows: s.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) }));

  function doImport() {
    start(async () => {
      setMessage(null);
      const r = await importRecipe(importUrl);
      if ("error" in r) return setMessage(r.error);
      setF((s) => ({
        ...s,
        title: r.title, servings: String(r.servings), prepMinutes: String(r.prepMinutes), sourceUrl: r.sourceUrl,
        instructions: r.instructions.join("\n"),
        rows: r.ingredients.length ? r.ingredients.map((i) => ({ name: i.name, quantity: i.quantity === null ? "" : String(i.quantity), unit: i.unit ?? "", note: i.note ?? "", category: "other", contains: [], optional: false })) : s.rows,
      }));
      setMessage("Got it! Have a look at the ingredients, then save.");
    });
  }

  // A pasted video description, social caption or transcript becomes ingredient rows and steps to review.
  function applyCaption() {
    const r = parseCaption(caption);
    const rows = [...f.rows.filter((x) => x.name.trim()), ...r.ingredients.map((p) => ({ name: p.name, quantity: p.quantity === null ? "" : String(p.quantity), unit: p.unit ?? "", note: p.note ?? "", category: "other", contains: [] as string[], optional: false }))];
    setF((s) => ({
      ...s,
      title: s.title.trim() ? s.title : (r.title ?? s.title),
      sourceUrl: captionLink.trim() || s.sourceUrl,
      instructions: [s.instructions.trim(), ...r.steps].filter(Boolean).join("\n"),
      rows: rows.length ? rows : s.rows,
    }));
    setMessage(r.ingredients.length || r.steps.length
      ? `Found ${r.ingredients.length} ${r.ingredients.length === 1 ? "ingredient" : "ingredients"} and ${r.steps.length} ${r.steps.length === 1 ? "step" : "steps"}. Check them, then save.`
      : "Nothing recognisable in that text. Try pasting the ingredients and the method.");
    if (r.ingredients.length || r.steps.length) setCaption("");
  }

  function addPasted() {
    const parsed = paste.split("\n").map(parseLine).filter((p): p is NonNullable<typeof p> => !!p);
    set("rows", [...f.rows.filter((r) => r.name.trim()), ...parsed.map((p) => ({ name: p.name, quantity: p.quantity === null ? "" : String(p.quantity), unit: p.unit ?? "", note: p.note ?? "", category: "other", contains: [], optional: false }))]);
    setPaste("");
  }

  function submit() {
    setMessage(null);
    const body = toJson(f);
    start(async () => {
      try {
        if (mode === "edit" && recipeId) {
          const r = await updateRecipeAction(recipeId, body);
          if (r && "error" in r) setMessage(r.error);
          return;
        }
        const res = await saveRecipe(body);
        if ("error" in res) return setMessage(res.error);
        setJson(body);
        setMatches(res.matches);
      } catch {
        setMessage("Hmm, something’s off. Check the form and try again.");
      }
    });
  }

  const top = matches?.[0];

  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="grid gap-6 lg:grid-cols-2 lg:items-start">
      <div className="grid gap-6">
      {mode === "new" && (
        <section className={`${card} grid gap-3`} aria-labelledby="import">
          <h2 id="import" className="font-display text-lg font-semibold">Grab it from a website</h2>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input type="url" value={importUrl} onChange={(e) => setImportUrl(e.target.value)} placeholder="https://…" className={input} aria-label="Recipe link" />
            <button type="button" onClick={doImport} disabled={pending || !importUrl} className={btnOutline}>Import</button>
          </div>
          <details className="rounded-2xl border border-dashed border-line p-3">
            <summary className="cursor-pointer text-sm">From a video or social post: paste its description, caption or transcript</summary>
            <div className="mt-3 grid gap-2">
              <p className="text-xs text-muted">Copy the text under the video (or the caption of the post) and paste it here. Ingredient lines and steps are picked out for you to check. It works best when the text has “Ingredients” and “Method” headings.</p>
              <textarea rows={6} value={caption} onChange={(e) => setCaption(e.target.value)} className={`${input} h-auto py-2`} aria-label="Pasted caption or description" />
              <input type="url" value={captionLink} onChange={(e) => setCaptionLink(e.target.value)} placeholder="Link to the video or post (optional)" aria-label="Link to the video or post" className={input} />
              <button type="button" onClick={applyCaption} disabled={!caption.trim()} className={`${btnOutline} justify-self-start`}>Fill the form</button>
            </div>
          </details>
        </section>
      )}

      <section className={`${card} grid gap-4`} aria-labelledby="basics">
        <h2 id="basics" className="font-display text-lg font-semibold">Recipe</h2>
        <label className={label}>Title<input required value={f.title} onChange={(e) => set("title", e.target.value)} className={input} maxLength={200} /></label>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <label className={label}>Servings<input type="number" min={1} max={100} required value={f.servings} onChange={(e) => set("servings", e.target.value)} className={input} /></label>
          <label className={label}>Prep (min)<input type="number" min={0} max={1440} value={f.prepMinutes} onChange={(e) => set("prepMinutes", e.target.value)} className={input} /></label>
          <label className={label}>Type<select value={f.type} onChange={(e) => set("type", e.target.value)} className={input}>{RECIPE_TYPES_SORTED.map((t) => <option key={t} value={t}>{cap(t)}</option>)}</select></label>
          <label className={label}>Cuisine<select value={f.cuisine} onChange={(e) => set("cuisine", e.target.value)} className={input}>{CUISINES_SORTED.map((t) => <option key={t}>{t}</option>)}</select></label>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={f.freezerFriendly} onChange={(e) => set("freezerFriendly", e.target.checked)} className="size-5 accent-[var(--olive)]" />Freezer-friendly</label>
          <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={f.batchFriendly} onChange={(e) => set("batchFriendly", e.target.checked)} className="size-5 accent-[var(--olive)]" />Batch-cook friendly</label>
          <label className={label}>Keeps in the fridge (days)<input type="number" min={0} max={60} value={f.fridgeDays} onChange={(e) => set("fridgeDays", e.target.value)} className={input} /></label>
        </div>
        <fieldset className="grid gap-1 sm:grid-cols-3">
          <legend className="mb-1 text-sm text-muted">Cooked with (so a batch session can be ordered)</legend>
          {COOK_METHODS.map((m) => (
            <label key={m} className="flex min-h-9 items-center gap-2 text-sm capitalize"><input type="checkbox" checked={f.cookWith.includes(m)} onChange={(e) => set("cookWith", e.target.checked ? [...f.cookWith, m] : f.cookWith.filter((x) => x !== m))} className="size-5 accent-[var(--olive)]" />{m}</label>
          ))}
        </fieldset>
        <label className={label}>Hands-on minutes (optional)<input type="number" min={0} max={1440} value={f.handsOn} onChange={(e) => set("handsOn", e.target.value)} className={input} /></label>
        <label className={label}>Source link (optional)<input type="url" value={f.sourceUrl} onChange={(e) => set("sourceUrl", e.target.value)} className={input} /></label>
      </section>

      {mode === "new" && (
        <section className={`${card} grid gap-2`} aria-labelledby="credit">
          <h2 id="credit" className="font-display text-lg font-semibold">Your credit</h2>
          <p className="text-sm text-muted">Your recipe shows “Source: {initials}”. Want your name on it instead?</p>
          <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={f.shareFullName} onChange={(e) => set("shareFullName", e.target.checked)} className="size-5 accent-[var(--olive)]" />Show my full name ({fullName})</label>
        </section>
      )}
      </div>

      <div className="grid gap-6">
      <section className={`${card} grid gap-4`} aria-labelledby="ings">
        <h2 id="ings" className="font-display text-lg font-semibold">Ingredients</h2>
        <datalist id="known-names">{names.map((n) => <option key={n} value={n} />)}</datalist>
        <div className="grid gap-2">
          {f.rows.map((r, i) => (
            <div key={i} className="grid grid-cols-[1fr_5rem_6rem_auto] gap-2 md:grid-cols-[2fr_6rem_7rem_2fr_auto_auto]">
              <input list="known-names" value={r.name} onChange={(e) => setRow(i, { name: e.target.value })} placeholder="Ingredient" aria-label={`Ingredient ${i + 1}`} className={input} />
              <input inputMode="decimal" value={r.quantity} onChange={(e) => setRow(i, { quantity: e.target.value })} placeholder="Qty" aria-label={`Quantity ${i + 1}`} className={input} />
              <select value={r.unit} onChange={(e) => setRow(i, { unit: e.target.value })} aria-label={`Unit ${i + 1}`} className={input}>
                <option value="">—</option>{UNITS.map((u) => <option key={u}>{u}</option>)}
              </select>
              <input value={r.note} onChange={(e) => setRow(i, { note: e.target.value })} placeholder="Note (finely chopped)" aria-label={`Note ${i + 1}`} className={`${input} col-span-2 md:col-span-1`} />
              {r.name.trim() && !known.has(r.name.trim().toLowerCase()) && !known.has(r.name.trim().toLowerCase().replace(/e?s$/, "")) ? (
                <div className="col-span-2 grid gap-2 md:col-span-1">
                  <select value={r.category} onChange={(e) => setRow(i, { category: e.target.value })} aria-label={`Category for new ingredient ${i + 1}`} className={input}>
                    {INGREDIENT_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                  </select>
                  <fieldset className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                    <legend className="sr-only">Contains</legend>
                    {CONTAINS_FLAGS.map((f) => (
                      <label key={f} className="flex min-h-8 items-center gap-1"><input type="checkbox" checked={r.contains.includes(f)} onChange={(e) => setRow(i, { contains: e.target.checked ? [...r.contains, f] : r.contains.filter((x) => x !== f) })} className="accent-[var(--olive)]" />{f}</label>
                    ))}
                  </fieldset>
                </div>
              ) : <span className="hidden md:block" />}
              <label className="col-span-2 flex min-h-8 items-center gap-1.5 text-xs text-muted md:col-span-6"><input type="checkbox" checked={r.optional} onChange={(e) => setRow(i, { optional: e.target.checked })} className="accent-[var(--olive)]" />Optional, served on the side (kept off the shopping list)</label>
              <IconButton type="button" tip="Remove ingredient" aria-label={`Remove ingredient ${i + 1}`} onClick={() => set("rows", f.rows.filter((_, j) => j !== i))} className="text-muted"><Trash2 className="size-4" aria-hidden /></IconButton>
            </div>
          ))}
        </div>
        <button type="button" onClick={() => set("rows", [...f.rows, blankRow()])} className={`${btnOutline} justify-self-start`}><Plus className="size-4" aria-hidden />Add ingredient</button>
        <details className="rounded-2xl border border-dashed border-line p-3">
          <summary className="cursor-pointer text-sm">Paste ingredients (one per line, e.g. “200 g carrots”)</summary>
          <div className="mt-3 grid gap-2">
            <textarea rows={5} value={paste} onChange={(e) => setPaste(e.target.value)} className={`${input} py-2`} aria-label="Paste ingredients" />
            <button type="button" onClick={addPasted} disabled={!paste.trim()} className={`${btnOutline} justify-self-start`}>Add to list</button>
          </div>
        </details>
      </section>

      <section className={`${card} grid gap-3`} aria-labelledby="method">
        <h2 id="method" className="font-display text-lg font-semibold">Method</h2>
        <label className={label}>One step per line<textarea rows={8} value={f.instructions} onChange={(e) => set("instructions", e.target.value)} className={`${input} h-auto py-2`} /></label>
      </section>

      </div>

      <div className="grid gap-3 lg:col-span-2">
      {message && <p role="status" className="rounded-xl bg-t-sage px-3 py-2 text-sm">{message}</p>}
      <div className="flex flex-wrap gap-3">
        <Submit className={btnPrimary} pending={pending}>{mode === "edit" ? "Save changes" : "Save recipe"}</Submit>
      </div>
      </div>

      {matches && matches.length > 0 && top && (
        <DuplicateDialog top={top} count={matches.length} json={json} canCustomise={canCustomise} pending={pending} start={start} onBack={() => setMatches(null)} />
      )}
    </form>
  );
}
