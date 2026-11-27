// Wipes every Platter table and migration record, then `npm run reset` migrates and reseeds from scratch.
// Neon Auth's own schema (neon_auth) is left alone: accounts survive, and a profile and family are made again on next sign-in.
import "../load-env";
import { db, sql } from "@/lib/db";

const url = new URL(process.env.DATABASE_URL ?? "postgres://none/none");
const target = `${url.hostname}${url.pathname}`;
if (!process.argv.includes("--yes")) {
  console.error(`This deletes ALL data in ${target}. Run again with --yes to go ahead (npm run reset -- --yes).`);
  process.exit(1);
}
console.log(`Resetting ${target} ...`);
await db.execute(sql`drop schema public cascade`);
await db.execute(sql`create schema public`);
await db.execute(sql`drop schema if exists drizzle cascade`);
console.log("Empty. Migrating and seeding next.");
process.exit(0);
