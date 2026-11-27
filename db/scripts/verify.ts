import "../load-env";
import { db, sql } from "@/lib/db";

const queries = {
  recipes: "select count(*)::int as n from recipes",
  recipe_ingredients: "select count(*)::int as n from recipe_ingredients",
  ingredients: "select count(*)::int as n from ingredients",
  produce_seasons: "select count(*)::int as n from produce_seasons",
  ingredient_substitutes: "select count(*)::int as n from ingredient_substitutes",
  pg_trgm: "select count(*)::int as n from pg_extension where extname = 'pg_trgm'",
  neon_auth_users: "select count(*)::int as n from neon_auth.user",
  desserts: "select count(*)::int as n from recipes where type = 'dessert'",
};

const main = async () => {
  const rows = await Promise.all(Object.entries(queries).map(async ([k, q]) => {
    // neon_auth only exists on Neon, so a missing table reads as "n/a" instead of failing the run.
    const r = await db.execute(sql.raw(q)).catch(() => null);
    return [k, r ? (r.rows[0] as { n: number }).n : "n/a"] as const;
  }));
  console.log(Object.fromEntries(rows));
  process.exit(0);
};

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
