"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";

export function ShopCopy({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      aria-label="Copy list as text"
      title="Copy list as text"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
      className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-card"
    >
      {done ? <Check className="size-5 text-olive" aria-hidden /> : <Copy className="size-5" aria-hidden />}
    </button>
  );
}
