import { DIET_TAGS } from "@/lib/domain/lists";
import { input, label } from "@/components/ui";

export const PORTIONS: [string, string][] = [
  ["0.5", "Child (half a portion)"], ["0.75", "Teen (three quarters)"], ["1", "Adult (a full portion)"], ["1.25", "Big appetite (1¼ portions)"], ["1.5", "Very hungry (1½ portions)"],
];

type Member = { name: string; portion: string; dietTags: string[]; proteinTarget: number | null; proteinOther: number };

// The fields for adding or editing a household member (the surrounding <form> and button belong to the caller).
export function MemberFields({ m }: { m?: Member }) {
  return (
    <>
      <label className={label}>Name<input name="name" required maxLength={60} defaultValue={m?.name} className={input} /></label>
      <label className={label}>Portion size
        <select name="portion" defaultValue={m ? String(Number(m.portion)) : "1"} className={input}>
          {PORTIONS.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
        </select>
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={label}>Protein goal (g a day, optional)<input name="proteinTarget" type="number" min={0} max={400} defaultValue={m?.proteinTarget ?? ""} placeholder="e.g. 125" className={input} /></label>
        <label className={label}>Protein from breakfast and shakes (g)<input name="proteinOther" type="number" min={0} max={400} defaultValue={m?.proteinOther ?? 0} className={input} /></label>
      </div>
      <fieldset className="grid gap-2 sm:grid-cols-2">
        <legend className="mb-1 text-sm text-muted">Diet</legend>
        {DIET_TAGS.map((t) => (
          <label key={t} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="diet" value={t} defaultChecked={m?.dietTags.includes(t)} className="size-5 accent-[var(--olive)]" />{t}</label>
        ))}
      </fieldset>
    </>
  );
}
