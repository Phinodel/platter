"use client";
import { useActionState, type ReactNode } from "react";
import type { ActionResult } from "@/lib/domain/action-result";

// A form for a guarded server action: a failure shows up as a friendly message next to the buttons instead of the error page.
export function ActionForm({ action, className, children }: { action: (formData: FormData) => Promise<ActionResult>; className?: string; children: ReactNode }) {
  const [state, run] = useActionState<ActionResult | undefined, FormData>((_prev, formData) => action(formData), undefined);
  return (
    <form action={run} className={className}>
      {children}
      {state && "error" in state && <p role="alert" className="mt-2 rounded-xl bg-t-pink px-3 py-2 text-sm">{state.error}</p>}
    </form>
  );
}
