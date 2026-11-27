"use client";
import { useActionState, useId, useRef, useState } from "react";
import { Submit } from "@/components/Submit";
import type { FormResult } from "@/app/actions/account";
import { FormMessage } from "@/components/FormMessage";
import { btnOutline, input } from "@/components/ui";

const MAX_SHOWN = 8;

// A search field: type a few letters and matching ingredients appear below, pick one (or press Add).
// Used for the leave-out list and the pantry staples.
export function NameAddForm({ action, placeholder, label, button, suggestions }: {
  action: (prev: FormResult, formData: FormData) => Promise<FormResult>; placeholder: string; label: string; button: string; suggestions: string[];
}) {
  const [state, run, pending] = useActionState<FormResult, FormData>(action, undefined);
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const box = useId();
  const ref = useRef<HTMLDivElement>(null);
  const q = text.trim().toLowerCase();
  const matches = q.length === 0 ? [] : [
    ...suggestions.filter((n) => n.toLowerCase().startsWith(q)),
    ...suggestions.filter((n) => !n.toLowerCase().startsWith(q) && n.toLowerCase().includes(q)),
  ].slice(0, MAX_SHOWN);
  return (
    <form action={async (fd) => { run(fd); setText(""); setOpen(false); }} className="grid gap-2">
      <div className="flex gap-2">
        <div ref={ref} className="relative flex-1" onBlur={(e) => { if (!ref.current?.contains(e.relatedTarget)) setOpen(false); }}>
          <input name="name" type="search" value={text} onChange={(e) => { setText(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
            onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}
            required maxLength={120} placeholder={placeholder} aria-label={label} autoComplete="off" role="combobox" aria-expanded={open && matches.length > 0} aria-controls={box} className={input} />
          {open && matches.length > 0 && (
            <ul id={box} role="listbox" className="absolute inset-x-0 top-full z-20 mt-1 grid max-h-64 overflow-auto rounded-xl border border-line bg-card p-1 shadow-[var(--shadow)]">
              {matches.map((n) => (
                <li key={n} role="option" aria-selected={false}>
                  <button type="button" className="min-h-10 w-full rounded-lg px-3 text-left text-sm hover:bg-t-grey" onClick={() => { setText(n); setOpen(false); }}>{n}</button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <Submit className={`${btnOutline} min-w-28 shrink-0`} pending={pending}>{button}</Submit>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
