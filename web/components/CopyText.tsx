"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { btnOutline } from "@/components/ui";

// Copies this site's address plus a path (so the right host is used in dev and in production).
export function CopyText({ path, label, done = "Copied!" }: { path: string; label: string; done?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" className={`${btnOutline} justify-self-start`} onClick={async () => {
      await navigator.clipboard.writeText(`${window.location.origin}${path}`);
      setOk(true);
      setTimeout(() => setOk(false), 1800);
    }}>
      {ok ? <Check className="size-4 text-olive" aria-hidden /> : <Copy className="size-4" aria-hidden />}{ok ? done : label}
    </button>
  );
}

// Many chat assistants cannot open links, so this copies the whole guide text instead of just its address.
export function CopyGuide({ label, done = "Guide copied" }: { label: string; done?: string }) {
  const [state, setState] = useState<"idle" | "ok" | "fail">("idle");
  return (
    <button type="button" className={`${btnOutline} justify-self-start`} onClick={async () => {
      try {
        const r = await fetch("/skills.md");
        if (!r.ok) throw new Error();
        await navigator.clipboard.writeText(await r.text());
        setState("ok");
      } catch { setState("fail"); }
      setTimeout(() => setState("idle"), 2400);
    }}>
      {state === "ok" ? <Check className="size-4 text-olive" aria-hidden /> : <Copy className="size-4" aria-hidden />}
      <span role="status">{state === "ok" ? done : state === "fail" ? "Could not copy, try again" : label}</span>
    </button>
  );
}
