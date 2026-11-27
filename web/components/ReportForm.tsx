"use client";
import { useActionState, useState } from "react";
import { Flag } from "lucide-react";
import { reportRecipe } from "@/app/actions/reports";
import type { FormResult } from "@/app/actions/account";
import { FormMessage } from "@/components/FormMessage";
import { Modal } from "@/components/Modal";
import { Submit } from "@/components/Submit";
import { REPORT_REASONS } from "@/lib/domain/lists";
import { btnOutline, btnPrimary, input, label } from "@/components/ui";

const LABELS: Record<(typeof REPORT_REASONS)[number], string> = {
  spam: "Spam or advertising",
  offensive: "Offensive or inappropriate",
  copyright: "Copied from somewhere without credit",
  wrong: "Wrong or unsafe (amounts, allergens, method)",
  other: "Something else",
};

function ReportDialog({ recipeId, onClose }: { recipeId: string; onClose: () => void }) {
  const [state, action] = useActionState<FormResult, FormData>(reportRecipe.bind(null, recipeId), undefined);
  const sent = !!state && "notice" in state;
  return (
    <Modal onClose={onClose} labelledBy="report-title">
      <h2 id="report-title" className="font-display text-xl font-semibold">Report this recipe</h2>
      {sent ? (
        <>
          <FormMessage state={state} />
          <button type="button" onClick={onClose} className={`${btnPrimary} justify-self-start`}>Close</button>
        </>
      ) : (
        <form action={action} className="grid gap-3">
          <label className={label}>What is wrong?
            <select name="reason" required defaultValue="" className={input}>
              <option value="" disabled>Choose…</option>
              {REPORT_REASONS.map((r) => <option key={r} value={r}>{LABELS[r]}</option>)}
            </select>
          </label>
          <label className={label}>Anything we should know? (optional)<textarea name="note" rows={3} maxLength={300} className={`${input} h-auto py-2`} /></label>
          <FormMessage state={state} />
          <div className="flex flex-wrap gap-2">
            <Submit className={btnPrimary}>Send report</Submit>
            <button type="button" onClick={onClose} className={btnOutline}>Cancel</button>
          </div>
        </form>
      )}
    </Modal>
  );
}

export function ReportForm({ recipeId }: { recipeId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-11 items-center gap-1.5 justify-self-start text-sm text-muted hover:text-ink"><Flag className="size-3.5" aria-hidden />Report this recipe</button>
      {open && <ReportDialog recipeId={recipeId} onClose={() => setOpen(false)} />}
    </>
  );
}
