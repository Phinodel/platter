import "server-only";
import { cache } from "react";
import { memo } from "@/lib/server/memo";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { MIN_INGREDIENTS, MIN_STEPS } from "@/lib/domain/rewards";

const QUALIFYING = sql`r.archived_at is null and r.hidden_at is null and not r.private
  and cardinality(r.instructions) >= ${MIN_STEPS}
  and (select count(*) from recipe_ingredients ri where ri.recipe_id = r.id) >= ${MIN_INGREDIENTS}`;

// Cached per person; any recipe write expires the "library" tag, so counts stay fresh.
const cachedCount = memo(
  async (userId: string): Promise<number> => {
    const res = await db.execute(sql`select count(*)::int as n from recipes r where r.created_by = ${userId} and ${QUALIFYING}`);
    return (res.rows[0] as { n: number }).n;
  },
  ["contribution-v1"],
  { tags: ["library"], revalidate: 600 },
);

// Complete recipes this user added (not archived, enough ingredients and steps).
export const contributionCount = cache((userId: string): Promise<number> => cachedCount(userId));

export const contributionCounts = async (userIds: string[]): Promise<Map<string, number>> => {
  if (!userIds.length) return new Map();
  const res = await db.execute(sql`select r.created_by as id, count(*)::int as n from recipes r
    where r.created_by in (${sql.join(userIds.map((u) => sql`${u}`), sql`, `)}) and ${QUALIFYING} group by r.created_by`);
  return new Map((res.rows as { id: string; n: number }[]).map((r) => [r.id, r.n]));
};
