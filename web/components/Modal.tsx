"use client";
import { useEffect, useRef, type ReactNode } from "react";

// A real <dialog>: focus stays inside, Escape closes it, and so does a click on the dimmed area outside the card.
export function Modal({ onClose, labelledBy, children }: { onClose: () => void; labelledBy: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-[22px] border border-line bg-card p-0 text-ink shadow-[var(--shadow)] backdrop:bg-black/40"
    >
      <div className="grid gap-4 p-5">{children}</div>
    </dialog>
  );
}
