"use client";
import dynamic from "next/dynamic";
import { useState } from "react";
import { Flag } from "lucide-react";

// The dialog (form, modal, labels) is only downloaded once someone opens it.
const ReportDialog = dynamic(() => import("@/components/ReportDialog").then((m) => m.ReportDialog), { ssr: false });

export function ReportForm({ recipeId }: { recipeId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-11 items-center gap-1.5 justify-self-start text-sm text-muted hover:text-ink"><Flag className="size-3.5" aria-hidden />Report this recipe</button>
      {open && <ReportDialog recipeId={recipeId} onClose={() => setOpen(false)} />}
    </>
  );
}
