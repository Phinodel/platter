import "server-only";
import { headers } from "next/headers";
import { and, count, eq, gt, lt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { rateEvents } from "@/lib/db/schema";

// Postgres-backed sliding window: fine at family-app scale. ponytail: swap for Redis/Upstash if traffic grows.
// `cost` lets one call use up several slots (e.g. one per new ingredient). The advisory lock makes the
// count-then-insert atomic per key, so parallel requests cannot all slip under the limit.
export const allow = async (key: string, max: number, windowSec: number, cost = 1): Promise<boolean> => {
  const since = new Date(Date.now() - windowSec * 1000);
  const ok = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${key}))`);
    const [r] = await tx.select({ n: count() }).from(rateEvents).where(and(eq(rateEvents.key, key), gt(rateEvents.at, since)));
    if (Number(r.n) + cost > max) return false;
    await tx.insert(rateEvents).values(Array.from({ length: cost }, () => ({ key })));
    return true;
  });
  if (Math.random() < 0.02) await db.delete(rateEvents).where(lt(rateEvents.at, new Date(Date.now() - 86_400_000)));
  return ok;
};

export const clientIp = async (): Promise<string> => {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim();
};

export const TOO_MANY = "Whoa, easy there. Give it a minute and try again.";
