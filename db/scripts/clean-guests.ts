// Deletes guest families that never saved a plan, plus guest families untouched for 60+ days. Dry run unless --apply.
import "../load-env";
import { db, sql } from "@/lib/db";

const apply = process.argv.includes("--apply");
const where = sql`guest_token is not null and (not exists (select 1 from meal_plans p where p.family_id = families.id) or created_at < now() - interval '60 days')`;
const [{ n }] = (await db.execute(sql`select count(*)::int as n from families where ${where}`)).rows as { n: number }[];
console.log(`${n} guest families ${apply ? "deleted" : "would be deleted (dry run)"}`);
if (apply) await db.execute(sql`delete from families where ${where}`);
process.exit(0);
