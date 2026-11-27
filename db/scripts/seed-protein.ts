// Fills in protein per 100 g (and a piece weight) for ingredients that have none. Dry run unless you pass --apply.
import "../load-env";
import { db, eq } from "@/lib/db";
import { ingredients } from "@/lib/db/schema";
import { inferProtein } from "@/lib/domain/protein";

const apply = process.argv.includes("--apply");
const rows = await db.select().from(ingredients);
let changed = 0;
let unknown = 0;
for (const r of rows) {
  if (r.proteinPer100g !== null) continue;
  const p = inferProtein(r.name);
  if (p.protein === null) { unknown++; continue; }
  changed++;
  if (!apply) console.log(`${r.name}: ${p.protein} g/100 g${p.piece ? `, piece ${p.piece} g` : ""}`);
  else await db.update(ingredients).set({ proteinPer100g: String(p.protein), pieceGrams: p.piece }).where(eq(ingredients.id, r.id));
}
console.log(`${changed} ingredients ${apply ? "updated" : "would be updated (dry run)"}, ${unknown} without a rule (spices, oils and the like)`);
process.exit(0);
