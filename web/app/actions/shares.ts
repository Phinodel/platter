"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/server/session";
import { allow, TOO_MANY } from "@/lib/server/rate-limit";
import { UserError, errorMessage, guarded } from "@/lib/domain/action-result";
import { contributionCount } from "@/lib/server/rewards";
import { CUSTOMISE_NEED } from "@/lib/domain/rewards";
import { copyVersion, createShare, noteShareActivity } from "@/lib/server/shares";
import { expireLibraryFromAction } from "@/lib/server/library-cache";

// Returns the link path for the share sheet. Expected failures come back as { error }.
export async function createShareLink(): Promise<{ path: string } | { error: string }> {
  try {
    const viewer = await requireUser();
    if (!(await allow(`share:${viewer.userId}`, 20, 3600))) throw new UserError(TOO_MANY);
    return { path: `/share/${await createShare(viewer.userId, viewer.familyId)}` };
  } catch (e) {
    const message = errorMessage(e);
    if (message) return { error: message };
    throw e;
  }
}

export const copyVersionAction = guarded(async (token: string, recipeId: string) => {
  const viewer = await requireUser();
  if (!(await allow(`share-copy:${viewer.userId}`, 60, 3600))) throw new UserError(TOO_MANY);
  if ((await contributionCount(viewer.userId)) < CUSTOMISE_NEED) throw new UserError("Share a recipe of your own first to unlock “Our version”.");
  const t = z.string().max(100).parse(token);
  await copyVersion(t, z.string().uuid().parse(recipeId), viewer.familyId, viewer.userId);
  await noteShareActivity(t, viewer, "copy");
  expireLibraryFromAction();
  revalidatePath(`/share/${token}`);
});
