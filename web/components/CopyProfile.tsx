"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { btnOutline } from "@/components/ui";

export function CopyProfile({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return (
    <div className="grid gap-3">
      <button type="button" className={`${btnOutline} justify-self-start`} onClick={async () => { await navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1800); }}>
        {ok ? <Check className="size-4 text-olive" aria-hidden /> : <Copy className="size-4" aria-hidden />}{ok ? "Copied!" : "Copy my household profile"}
      </button>
      <details className="rounded-2xl border border-dashed border-line p-3 text-sm">
        <summary className="cursor-pointer text-muted">See what gets copied</summary>
        <pre className="mt-3 whitespace-pre-wrap font-mono text-xs">{text}</pre>
      </details>
    </div>
  );
}
