"use client";
import { useActionState } from "react";
import { Submit } from "@/components/Submit";
import { saveLinkRecipe, updateLinkRecipeAction } from "@/app/actions/recipes";
import type { FormResult } from "@/app/actions/account";
import { FormMessage } from "@/components/FormMessage";
import { btnPrimary, card, input, label } from "@/components/ui";

export function LinkRecipeForm({ recipeId, initial }: { recipeId?: string; initial?: { title: string; url: string; note: string } }) {
  const [state, action, pending] = useActionState<FormResult, FormData>(recipeId ? updateLinkRecipeAction.bind(null, recipeId) : saveLinkRecipe, undefined);
  return (
    <form action={action} className={`${card} grid gap-4`}>
      <label className={label}>Title<input name="title" required maxLength={200} defaultValue={initial?.title} placeholder="Creamy garlic pasta from that reel" className={input} /></label>
      <label className={label}>Link to the video or post<input name="url" type="url" required maxLength={2000} defaultValue={initial?.url} placeholder="https://www.youtube.com/watch?v=…" className={input} /></label>
      <label className={label}>Note (optional)<textarea name="note" rows={3} maxLength={300} defaultValue={initial?.note} placeholder="Starts at 2:10, halve the chilli" className={`${input} h-auto py-2`} /></label>
      <p className="text-sm text-muted">Private: only your family can see it. It is never added to the shared library, and it can go in your plan like any other recipe.</p>
      <FormMessage state={state} />
      <div><Submit className={btnPrimary} pending={pending}>{recipeId ? "Save changes" : "Save the link"}</Submit></div>
    </form>
  );
}
