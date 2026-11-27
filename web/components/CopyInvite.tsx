"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { btnOutline } from "@/components/ui";

export function CopyInvite({ code }: { code: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(`${window.location.origin}/join/${code}`);
    setDone(true);
    setTimeout(() => setDone(false), 1500);
  };
  return (
    <button type="button" onClick={copy} className={btnOutline}>
      {done ? <Check className="size-4 text-olive" aria-hidden /> : <Copy className="size-4" aria-hidden />}
      {done ? "Link copied" : "Copy invite link"}
    </button>
  );
}
