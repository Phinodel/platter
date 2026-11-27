"use client";
import type { ComponentProps } from "react";
import { useFormStatus } from "react-dom";

export function Spinner({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`inline-block size-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none ${className}`} />;
}

// A submit button that shows a spinner and refuses clicks while its form is waiting for the server.
// The spinner replaces the label in place: the label stays (invisible) so the button keeps its size and nothing jumps.
// Forms that run their own transition (no form action) pass `pending` themselves.
export function Submit({ pending, disabled, children, className = "", ...props }: ComponentProps<"button"> & { pending?: boolean }) {
  const status = useFormStatus();
  const busy = pending ?? status.pending;
  return (
    <button {...props} className={/\b(absolute|fixed|sticky|relative)\b/.test(className) ? className : `${className} relative`} disabled={busy || disabled} aria-busy={busy || undefined}>
      {busy && <Spinner className="absolute inset-0 m-auto" />}
      <span className={busy ? "invisible contents" : "contents"}>{children}</span>
    </button>
  );
}
