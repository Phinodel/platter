"use client";
import { useSyncExternalStore } from "react";

type Item = { id: number; text: string };
let items: Item[] = [];
let next = 0;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const EMPTY: Item[] = [];

export const dismissToast = (id: number) => { items = items.filter((i) => i.id !== id); emit(); };

// A small message at the bottom of the screen, for things that failed after the page already showed the change.
export const toast = (text: string) => {
  const id = ++next;
  items = [...items.slice(-2), { id, text }];
  emit();
  setTimeout(() => dismissToast(id), 6000);
};

// Runs a server action and says so if it came back with an error or blew up. Returns true when it worked.
export const attempt = async (run: () => Promise<unknown>, failure: string): Promise<boolean> => {
  try {
    const r = await run();
    if (r && typeof r === "object" && "error" in r) { toast(String((r as { error: unknown }).error)); return false; }
    return true;
  } catch {
    toast(failure);
    return false;
  }
};

export function Toaster() {
  const list = useSyncExternalStore((cb) => { subs.add(cb); return () => { subs.delete(cb); }; }, () => items, () => EMPTY);
  if (!list.length) return null;
  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-20 z-50 mx-auto grid max-w-md gap-2 md:bottom-4">
      {list.map((t) => (
        <div key={t.id} role="alert" className="pointer-events-auto flex items-center justify-between gap-3 rounded-2xl border border-dot-pink bg-t-pink px-4 py-3 text-sm shadow-[var(--shadow)]">
          <span>{t.text}</span>
          <button type="button" className="min-h-9 shrink-0 px-2 underline" onClick={() => dismissToast(t.id)}>Dismiss</button>
        </div>
      ))}
    </div>
  );
}
