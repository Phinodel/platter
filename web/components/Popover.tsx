"use client";
import { useEffect, useRef, type ReactNode } from "react";

// A <details> menu that also closes when you click or tap anywhere else, or press Escape.
export function Popover({ summary, summaryClassName, panelClassName, children }: { summary: ReactNode; summaryClassName: string; panelClassName: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = () => ref.current?.removeAttribute("open");
    const outside = (e: PointerEvent) => { if (ref.current?.open && !ref.current.contains(e.target as Node)) close(); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", esc); };
  }, []);
  return (
    <details ref={ref} className="relative">
      <summary className={`${summaryClassName} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>{summary}</summary>
      <div className={panelClassName}>{children}</div>
    </details>
  );
}
