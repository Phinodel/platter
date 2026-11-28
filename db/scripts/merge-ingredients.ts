import "../load-env";
import pg from "pg";
import { canonicalIngredient } from "@/lib/domain/ingredient-line";

// One-off clean-up: ingredients that are really another one spelled differently ("garlic clove", "cm ginger", "tbsp dill",
// see canonicalIngredient) are folded into the real ingredient, in recipes, family overrides, pantry, leave-outs and so on.
// Dry run by default; add --apply to write. Safe to run again.
const apply = process.argv.includes("--apply");
const c = new pg.Client({ connectionString: process.env.DATABASE_URL });

const main = async () => {
  await c.connect();
  await c.query("begin");
  const { rows: all } = await c.query("select id, name, category, contains from ingredients");
  const byName = new Map(all.map((r) => [r.name as string, r]));
  const { rows: fks } = await c.query(`select cl.relname as tbl, a.attname as col from pg_constraint k
    join pg_class cl on cl.oid = k.conrelid join pg_attribute a on a.attrelid = k.conrelid and a.attnum = any(k.conkey)
    where k.contype = 'f' and k.confrelid = 'ingredients'::regclass`);

  // Move every reference from one ingredient to another; a row the target already has is simply dropped.
  const move = async (from: string, to: string) => {
    for (const { tbl, col } of fks) {
      await c.query("savepoint s");
      try { await c.query(`update ${tbl} set ${col} = $1 where ${col} = $2`, [to, from]); await c.query("release s"); }
      catch (e) {
        if ((e as { code?: string }).code !== "23505") throw e;
        await c.query("rollback to s");
        // row by row: keep the ones that can move, drop the ones that would collide
        const { rows } = await c.query(`select ctid from ${tbl} where ${col} = $1`, [from]);
        for (const r of rows) {
          await c.query("savepoint r");
          try { await c.query(`update ${tbl} set ${col} = $1 where ctid = $2`, [to, r.ctid]); await c.query("release r"); }
          catch { await c.query("rollback to r"); await c.query(`delete from ${tbl} where ctid = $1`, [r.ctid]); }
        }
      }
    }
  };

  let rewritten = 0, merged = 0;
  for (const old of all) {
    const canon = canonicalIngredient({ name: old.name, quantity: null, unit: null });
    if (canon.name === old.name) continue;
    let target = byName.get(canon.name);
    if (!target) {
      const { rows } = await c.query("insert into ingredients (name, category, contains) values ($1, $2, $3) returning id, name, category, contains", [canon.name, old.category, old.contains]);
      target = rows[0]; byName.set(canon.name, target);
    }
    // Recipe lines also need their quantity and unit converted (2 cm ginger is 10 g ginger).
    for (const t of ["recipe_ingredients", "customisation_ingredients"]) {
      const { rows } = await c.query(`select ctid, quantity::float as q, unit from ${t} where ingredient_id = $1`, [old.id]);
      for (const r of rows) {
        const n = canonicalIngredient({ name: old.name, quantity: r.q, unit: r.unit });
        await c.query("savepoint l");
        try { await c.query(`update ${t} set ingredient_id = $1, quantity = $2, unit = $3 where ctid = $4`, [target.id, n.quantity, n.unit, r.ctid]); await c.query("release l"); rewritten++; }
        catch { await c.query("rollback to l"); await c.query(`delete from ${t} where ctid = $1`, [r.ctid]); merged++; }
      }
    }
    await move(old.id, target.id);
    await c.query("delete from ingredients where id = $1", [old.id]);
    console.log(`${old.name} -> ${canon.name}`);
  }
  console.log(`${apply ? "applied" : "dry run"}: ${rewritten} recipe lines rewritten, ${merged} duplicates dropped`);
  await c.query(apply ? "commit" : "rollback");
  await c.end();
};
main().catch(async (e) => { console.error(e); await c.query("rollback").catch(() => {}); process.exit(1); });
