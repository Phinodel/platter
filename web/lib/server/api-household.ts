import "server-only";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { householdMembers } from "@/lib/db/schema";
import { DIET_TAGS } from "@/lib/domain/lists";
import { clock } from "@/lib/domain/session";
import { apiError, apiJson } from "@/lib/server/api";
import { allow } from "@/lib/server/rate-limit";
import { getFamily } from "@/lib/server/queries";
import { loadHousehold } from "@/lib/server/household";
import type { ApiViewer } from "@/lib/server/api-auth";
import {
  addLeaveOutByName, addPantryByName, addRoutineData, kitchenSchema, memberSchema, removeLeaveOutByName, removeMemberData, removePantryByName,
  removeRoutineData, routineSchema, saveKitchenData, saveMemberData, setFishRuleData, setMealTargetData,
} from "@/lib/server/household-write";

const names = z.object({ add: z.array(z.string().trim().min(1).max(120)).max(30).optional(), remove: z.array(z.string().trim().min(1).max(120)).max(30).optional() }).strict();
const ids = z.array(z.string().uuid()).max(40);

const memberPatch = z.object({
  id: z.string().uuid(), name: z.string().trim().min(1).max(60).optional(), portion: z.number().min(0.25).max(2).optional(),
  proteinTarget: z.number().int().min(0).max(400).nullable().optional(), proteinOther: z.number().int().min(0).max(400).optional(), dietTags: z.array(z.enum(DIET_TAGS)).optional(),
}).strict();

export const householdPatchSchema = z.object({
  rules: z.object({ fishOnTheDay: z.boolean().optional(), mealTarget: z.number().int().min(1).max(100).nullable().optional() }).strict().optional(),
  kitchen: kitchenSchema.partial().strict().optional(),
  members: z.object({ add: z.array(memberSchema.strict()).max(10).optional(), update: z.array(memberPatch).max(20).optional(), remove: ids.optional() }).strict().optional(),
  leaveOut: names.optional(),
  pantry: names.optional(),
  routine: z.object({ add: z.array(routineSchema.strict()).max(20).optional(), remove: ids.optional() }).strict().optional(),
}).strict();

// Applies the changes in order and says what it skipped (unknown ingredient names, members that are not in this family).
export const patchHousehold = async (v: ApiViewer, body: unknown) => {
  if (!(await allow(`api-household:${v.userId}`, 60, 3600))) return apiError(429, "rate_limited", "Too many settings changes. Wait and retry.");
  const parsed = householdPatchSchema.safeParse(body);
  if (!parsed.success) return apiError(422, "invalid_settings", "The settings do not match the rules. See details.", { details: parsed.error.issues.slice(0, 15).map((i) => ({ path: i.path.join("."), message: i.message })) });
  const p = parsed.data;
  const skipped: { what: string; reason: string }[] = [];
  const f = v.familyId;

  if (p.rules?.fishOnTheDay !== undefined) await setFishRuleData(f, p.rules.fishOnTheDay);
  if (p.rules && "mealTarget" in p.rules && p.rules.mealTarget !== undefined) await setMealTargetData(f, p.rules.mealTarget);

  if (p.kitchen) {
    const fam = await getFamily(f);
    await saveKitchenData(f, kitchenSchema.parse({
      burners: p.kitchen.burners ?? fam.burners, maxParallel: p.kitchen.maxParallel ?? fam.maxParallel,
      batchStart: p.kitchen.batchStart ?? clock(fam.batchStartMinutes), batchDay: p.kitchen.batchDay === undefined ? fam.batchDay : p.kitchen.batchDay,
      extras: p.kitchen.extras ?? (fam.kitchenExtras as never),
    }));
  }

  for (const m of p.members?.add ?? []) await saveMemberData(f, null, m);
  for (const u of p.members?.update ?? []) {
    const [cur] = await db.select().from(householdMembers).where(and(eq(householdMembers.id, u.id), eq(householdMembers.familyId, f)));
    if (!cur) { skipped.push({ what: `member ${u.id}`, reason: "not in this household" }); continue; }
    await saveMemberData(f, u.id, memberSchema.parse({
      name: u.name ?? cur.name, portion: u.portion ?? Number(cur.portion), proteinTarget: u.proteinTarget === undefined ? cur.proteinTarget : u.proteinTarget,
      proteinOther: u.proteinOther ?? cur.proteinOther, dietTags: u.dietTags ?? (cur.dietTags as never),
    }));
  }
  for (const id of p.members?.remove ?? []) await removeMemberData(f, id);

  for (const n of p.leaveOut?.add ?? []) if (!(await addLeaveOutByName(f, n))) skipped.push({ what: `leave out "${n}"`, reason: "unknown ingredient" });
  for (const n of p.leaveOut?.remove ?? []) if (!(await removeLeaveOutByName(f, n))) skipped.push({ what: `stop leaving out "${n}"`, reason: "unknown ingredient" });
  for (const n of p.pantry?.add ?? []) if (!(await addPantryByName(f, n))) skipped.push({ what: `pantry "${n}"`, reason: "unknown ingredient" });
  for (const n of p.pantry?.remove ?? []) if (!(await removePantryByName(f, n))) skipped.push({ what: `remove pantry "${n}"`, reason: "unknown ingredient" });

  for (const r of p.routine?.add ?? []) await addRoutineData(f, r);
  for (const id of p.routine?.remove ?? []) await removeRoutineData(f, id);

  return apiJson(200, { applied: true, skipped, household: await loadHousehold(f) });
};
