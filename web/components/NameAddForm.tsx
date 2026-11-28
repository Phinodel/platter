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
  const [active, setActive] = useState(-1);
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
          <input name="name" type="search" value={text} onChange={(e) => { setText(e.target.value); setOpen(true); setActive(-1); }} onFocus={() => setOpen(true)}
            onKeyDown={(e) => {
              const shown = open && matches.length > 0;
              if (e.key === "Escape") setOpen(false);
              else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                if (!shown) { setOpen(true); return; }
                setActive((a) => (e.key === "ArrowDown" ? (a + 1) % matches.length : (a <= 0 ? matches.length : a) - 1));
              } else if (e.key === "Enter" && shown && active >= 0) { e.preventDefault(); setText(matches[active]); setOpen(false); setActive(-1); }
            }}
            aria-activedescendant={open && active >= 0 ? `${box}-${active}` : undefined}
            required maxLength={120} placeholder={placeholder} aria-label={label} autoComplete="off" role="combobox" aria-expanded={open && matches.length > 0} aria-controls={box} className={input} />
          {open && matches.length > 0 && (
            <ul id={box} role="listbox" className="absolute inset-x-0 top-full z-20 mt-1 grid max-h-64 overflow-auto rounded-xl border border-line bg-card p-1 shadow-[var(--shadow)]">
              {matches.map((n, i) => (
                <li key={n} id={`${box}-${i}`} role="option" aria-selected={i === active}>
                  <button type="button" tabIndex={-1} className={`min-h-10 w-full rounded-lg px-3 text-left text-sm hover:bg-t-grey ${i === active ? "bg-t-grey" : ""}`} onClick={() => { setText(n); setOpen(false); }}>{n}</button>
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
