"use client";
import type { useTransition } from "react";
import { customiseExisting, chooseExisting, saveAnyway } from "@/app/actions/recipes";
import type { Match } from "@/lib/domain/duplicates";
import { btnOutline, btnPrimary } from "@/components/ui";
import { Modal } from "@/components/Modal";
import { attempt } from "@/components/Toaster";

type Start = ReturnType<typeof useTransition>[1];

export function DuplicateDialog({ top, count, json, pending, start, onBack, canCustomise }: { top: Match; count: number; json: string; pending: boolean; start: Start; onBack: () => void; canCustomise: boolean }) {
  const sharedTitle = top.titleSim >= 0.5;
  return (
    <Modal onClose={onBack} labelledBy="dup-title">
        <h2 id="dup-title" className="font-display text-xl font-semibold">This one looks familiar</h2>
        <div className="grid gap-2 rounded-2xl bg-t-grey p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium">{top.title}</span>
            <span className="inline-flex items-center rounded-full bg-t-orange px-2.5 py-1 text-xs">{Math.round(top.ratio * 100)}% match</span>
          </div>
          <p className="text-sm text-muted">{sharedTitle ? "Same title · " : ""}{top.shared} of {top.total} ingredients shared</p>
          {top.onlyInDraft.length > 0 && <p className="text-sm">Only in yours: {top.onlyInDraft.join(", ")}</p>}
          {top.onlyInBase.length > 0 && <p className="text-sm">Only in theirs: {top.onlyInBase.join(", ")}</p>}
        </div>
        {count > 1 && <p className="text-xs text-muted">{count - 1} other similar {count - 1 === 1 ? "recipe" : "recipes"} found; the top match is shown.</p>}
        <div className="grid gap-2">
          {canCustomise && (
            <>
              <button type="button" className={btnPrimary} disabled={pending} onClick={() => start(async () => { await attempt(() => customiseExisting(top.id, json), "Couldn’t save that. Please try again."); })}>Make it ours</button>
              <span className="text-xs text-muted">Your tweaks become “Our version”.</span>
            </>
          )}
          <button type="button" className={canCustomise ? btnOutline : btnPrimary} disabled={pending} onClick={() => start(() => chooseExisting(top.id))}>Use this one as it is</button>
          <button type="button" className="min-h-11 text-sm underline" disabled={pending} onClick={() => start(async () => { await attempt(() => saveAnyway(json, top.id), "Couldn’t save that. Please try again."); })}>Save mine anyway</button>
          <button type="button" className="min-h-11 text-sm text-muted" onClick={onBack}>Back to the form</button>
        </div>
    </Modal>
  );
}
