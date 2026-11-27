// Adds missing allergen flags to ingredients (never removes). Dry run by default: pass --apply to write.
import "../load-env";
import { db, eq } from "@/lib/db";
import { ingredients } from "@/lib/db/schema";
import { inferContains } from "@/lib/domain/allergens";

const apply = process.argv.includes("--apply");
const rows = await db.select().from(ingredients);
let changed = 0;
for (const r of rows) {
  const next = inferContains(r.name, r.contains);
  if (next.length === r.contains.length) continue;
  changed++;
  console.log(`${r.name}: [${r.contains}] -> [${next}]`);
  if (apply) await db.update(ingredients).set({ contains: next }).where(eq(ingredients.id, r.id));
}
console.log(`${changed} of ${rows.length} ingredients ${apply ? "updated" : "would change (dry run)"}`);
process.exit(0);
