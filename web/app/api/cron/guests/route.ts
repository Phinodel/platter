import { timingSafeEqual } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { dropOldJoinRequests } from "@/lib/server/family-ops";
import { pruneOldShopping } from "@/lib/server/plan-ops";
import { todayParis } from "@/lib/domain/dates";

// Daily (see vercel.json): drop guest families that never saved a plan or sat untouched for 60 days, plus housekeeping.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const sent = Buffer.from(request.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  if (!secret || sent.length !== want.length || !timingSafeEqual(sent, want)) return new Response("Unauthorized", { status: 401 });
  const res = await db.execute(sql`delete from families where guest_token is not null and (not exists (select 1 from meal_plans p where p.family_id = families.id) or created_at < now() - interval '60 days')`);
  // Housekeeping: old read notifications and expired rate-limit events.
  const notes = await db.execute(sql`delete from notifications where read_at is not null and read_at < now() - interval '90 days'`);
  await dropOldJoinRequests();
  const shopping = await pruneOldShopping(todayParis());
  const events = await db.execute(sql`delete from rate_events where at < now() - interval '1 day'`);
  return Response.json({ guestFamilies: res.rowCount ?? 0, notifications: notes.rowCount ?? 0, rateEvents: events.rowCount ?? 0, shoppingRows: shopping });
}
