"use client";
import type { ComponentProps, ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Spinner } from "@/components/Submit";

export function Tip({ tip, children }: { tip: string; children: ReactNode }) {
  return (
    <span className="group/tip relative inline-flex">
      {children}
      <span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 -translate-x-1/2 whitespace-nowrap rounded-full bg-ink px-2.5 py-1 text-xs font-normal text-card opacity-0 shadow-[var(--shadow)] transition group-hover/tip:opacity-100 group-focus-within/tip:opacity-100">
        {tip}
      </span>
    </span>
  );
}

// Icon-only button; while its form waits for the server the icon becomes a spinner and the button ignores clicks.
export function IconButton({ tip, className = "", children, disabled, ...props }: ComponentProps<"button"> & { tip: string }) {
  const { pending } = useFormStatus();
  return (
    <Tip tip={tip}>
      <button aria-label={tip} {...props} disabled={pending || disabled} aria-busy={pending || undefined} className={`grid size-11 shrink-0 place-items-center rounded-full ${className}`}>
        {pending ? <Spinner /> : children}
      </button>
    </Tip>
  );
}
