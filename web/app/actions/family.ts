"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { allow, TOO_MANY } from "@/lib/server/rate-limit";
import { getFamilyProfiles } from "@/lib/server/queries";
import { requireUser } from "@/lib/server/session";
import { cancelJoinRequest, decideJoin, familySummary, leaveFamily, regenerateInviteCode, requestJoin } from "@/lib/server/family-ops";
import { guarded, UserError } from "@/lib/domain/action-result";
import { expireLibraryFromAction } from "@/lib/server/library-cache";

async function regenerateInviteActionImpl() {
  const viewer = await requireUser();
  await regenerateInviteCode(viewer.familyId);
  revalidatePath("/family");
}

async function joinActionImpl(code: string, formData: FormData) {
  const viewer = await requireUser();
  if (!(await allow(`invite:${viewer.userId}`, 20, 3600))) throw new UserError(TOO_MANY);
  const target = await requestJoin(viewer.userId, viewer.name, z.string().min(4).max(20).parse(code), formData.get("history") === "on");
  if (!target) throw new UserError("That invite code has already been used or has expired.");
  revalidatePath("/", "layout");
  redirect("/family");
}

// Any member of the family can accept or decline; nobody gets in without one of them agreeing.
async function decideJoinActionImpl(requesterId: string, accept: boolean) {
  const viewer = await requireUser();
  const note = await decideJoin(z.string().min(1).max(200).parse(requesterId), viewer.familyId, viewer.name, accept);
  if (!note) throw new UserError("Not found");
  // Joining moves the newcomer's recipes (including saved links) to this family; the shared library must not keep the old owner.
  if (accept) expireLibraryFromAction();
  revalidatePath("/", "layout");
}

async function cancelJoinRequestActionImpl() {
  const viewer = await requireUser();
  await cancelJoinRequest(viewer.userId);
  revalidatePath("/", "layout");
  redirect("/family");
}

async function findInviteActionImpl(formData: FormData) {
  const viewer = await requireUser();
  if (!(await allow(`invite:${viewer.userId}`, 20, 3600))) throw new UserError(TOO_MANY);
  const code = z.string().trim().min(4).max(20).parse(formData.get("code"));
  redirect(`/join/${encodeURIComponent(code.toUpperCase())}`);
}

async function leaveFamilyActionImpl() {
  const viewer = await requireUser();
  if ((await familySummary(viewer.familyId)).members < 2) throw new UserError("You’re the only one here, so there’s nobody to leave.");
  await leaveFamily(viewer.userId, viewer.name, viewer.familyId);
  expireLibraryFromAction();
  revalidatePath("/", "layout");
  redirect("/family");
}

// Any member can remove another member; the removed person gets a fresh family of their own.
async function removeMemberActionImpl(userId: string) {
  const viewer = await requireUser();
  const target = (await getFamilyProfiles(viewer.familyId)).find((p) => p.id === userId);
  if (!target || target.id === viewer.userId) throw new UserError("Not found");
  await leaveFamily(target.id, target.displayName, viewer.familyId);
  expireLibraryFromAction();
  revalidatePath("/family");
}
export const regenerateInviteAction = guarded(regenerateInviteActionImpl);
export const joinAction = guarded(joinActionImpl);
export const decideJoinAction = guarded(decideJoinActionImpl);
export const cancelJoinRequestAction = guarded(cancelJoinRequestActionImpl);
export const findInviteAction = guarded(findInviteActionImpl);
export const leaveFamilyAction = guarded(leaveFamilyActionImpl);
export const removeMemberAction = guarded(removeMemberActionImpl);
