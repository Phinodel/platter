"use client";
import { useState } from "react";
import { Check, Share2 } from "lucide-react";
import { createShareLink } from "@/app/actions/shares";
import { btnOutline } from "@/components/ui";

// Makes a link to all your recipes (valid 7 days, replaces your previous one), then opens the share sheet or copies it.
export function ShareLinkButton() {
  const [state, setState] = useState<"idle" | "ok" | string>("idle");
  return (
    <span className="grid gap-1">
      <button type="button" className={btnOutline} onClick={async () => {
        const r = await createShareLink();
        if ("error" in r) return setState(r.error);
        const url = `${window.location.origin}${r.path}`;
        if (navigator.share) {
          try { await navigator.share({ title: "My recipes on Platter", text: "My recipes. The link works for 7 days.", url }); } catch { /* closed the sheet */ }
          return setState("idle");
        }
        await navigator.clipboard.writeText(url);
        setState("ok");
        setTimeout(() => setState("idle"), 2400);
      }}>
        {state === "ok" ? <Check className="size-4 text-olive" aria-hidden /> : <Share2 className="size-4" aria-hidden />}
        {state === "ok" ? "Link copied (valid 7 days)" : "Share my recipes"}<span role="status" className="sr-only">{state === "ok" ? "Link copied" : ""}</span>
      </button>
      {state !== "idle" && state !== "ok" && <span role="alert" className="text-sm">{state}</span>}
    </span>
  );
}
