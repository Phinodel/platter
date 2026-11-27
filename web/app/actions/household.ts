"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/server/session";
import { DIET_TAGS, KITCHEN_EXTRAS } from "@/lib/domain/lists";
import {
  addLeaveOutByName, addPantryByName, addRoutineData, kitchenSchema, memberSchema, removeRoutineData, routineSchema, saveKitchenData, saveMemberData, setFishRuleData,
} from "@/lib/server/household-write";
import { db } from "@/lib/db";
import { and, eq } from "drizzle-orm";
import { familyExcluded } from "@/lib/db/schema";
import type { FormResult } from "@/app/actions/account";
import { guarded } from "@/lib/domain/action-result";

const done = () => revalidatePath("/", "layout");
const optionalInt = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : Number(v));

// Adds a household member, or updates one when `memberId` is given.
async function saveMemberImpl(memberId: string | null, formData: FormData) {
  const viewer = await requireUser();
  const diet = formData.getAll("diet").map(String).filter((t): t is (typeof DIET_TAGS)[number] => (DIET_TAGS as readonly string[]).includes(t));
  const d = memberSchema.parse({ name: formData.get("name"), portion: Number(formData.get("portion") ?? 1), proteinTarget: optionalInt(formData.get("proteinTarget")), proteinOther: Number(formData.get("proteinOther") || 0), dietTags: diet });
  await saveMemberData(viewer.familyId, memberId ? z.string().uuid().parse(memberId) : null, d, !memberId && formData.get("self") === "1" ? viewer.userId : undefined);
  done();
}

async function saveKitchenImpl(formData: FormData) {
  const viewer = await requireUser();
  const batchDay = String(formData.get("batchDay") ?? "");
  const extras = formData.getAll("extras").map(String).filter((e): e is (typeof KITCHEN_EXTRAS)[number] => (KITCHEN_EXTRAS as readonly string[]).includes(e));
  const d = kitchenSchema.parse({ burners: Number(formData.get("burners")), maxParallel: Number(formData.get("maxParallel")), batchStart: formData.get("start"), batchDay: batchDay === "" ? null : Number(batchDay), extras });
  await saveKitchenData(viewer.familyId, d);
  done();
}

export async function setFishRule(formData: FormData) {
  const viewer = await requireUser();
  await setFishRuleData(viewer.familyId, formData.get("fish") === "on");
  done();
}

export async function addLeaveOut(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const viewer = await requireUser();
  const name = z.string().trim().min(1).max(120).safeParse(formData.get("name"));
  if (!name.success) return { error: "Type an ingredient, like garlic." };
  if (!(await addLeaveOutByName(viewer.familyId, name.data))) return { error: "We do not know that ingredient yet. It appears here once a recipe uses it." };
  done();
  return { notice: "Left out from now on." };
}

export async function removeLeaveOut(ingredientId: string) {
  const viewer = await requireUser();
  await db.delete(familyExcluded).where(and(eq(familyExcluded.familyId, viewer.familyId), eq(familyExcluded.ingredientId, z.string().uuid().parse(ingredientId))));
  done();
}

export async function addPantry(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const viewer = await requireUser();
  const name = z.string().trim().min(1).max(120).safeParse(formData.get("name"));
  if (!name.success) return { error: "Type an ingredient, like olive oil." };
  if (!(await addPantryByName(viewer.familyId, name.data))) return { error: "We do not know that ingredient yet. It appears here once a recipe uses it." };
  done();
  return { notice: "Added to your pantry staples." };
}

async function addRoutineImpl(formData: FormData) {
  const viewer = await requireUser();
  const d = routineSchema.parse({ label: formData.get("label"), amount: String(formData.get("amount") ?? "") || null, category: formData.get("category") });
  await addRoutineData(viewer.familyId, d);
  done();
}

export async function removeRoutine(id: string) {
  const viewer = await requireUser();
  await removeRoutineData(viewer.familyId, z.string().uuid().parse(id));
  done();
}
export const saveMember = guarded(saveMemberImpl);
export const saveKitchen = guarded(saveKitchenImpl);
export const addRoutine = guarded(addRoutineImpl);
