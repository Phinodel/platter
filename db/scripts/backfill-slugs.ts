import "../load-env";
import { backfillSlugs } from "@/lib/server/slug";

// Gives every public recipe that has no readable address one. Safe to run again (only touches recipes without a slug).
backfillSlugs().then((n) => { console.log(`slugs added: ${n}`); process.exit(0); }, (e) => { console.error(e); process.exit(1); });
