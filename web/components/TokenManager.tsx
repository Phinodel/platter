"use client";
import { useActionState, useState } from "react";
import { Submit } from "@/components/Submit";
import { Check, Copy } from "lucide-react";
import { makeToken, revokeTokenAction, type FormResult } from "@/app/actions/account";
import { FormMessage } from "@/components/FormMessage";
import { btnOutline, btnPrimary, input, label } from "@/components/ui";

type Row = { id: string; name: string; prefix: string; createdAt: Date; lastUsedAt: Date | null };

export function TokenManager({ tokens }: { tokens: Row[] }) {
  const [state, action, pending] = useActionState<FormResult | { token: string }, FormData>(makeToken, undefined);
  const [copied, setCopied] = useState(false);
  const token = state && "token" in state ? state.token : null;
  return (
    <div className="grid gap-4">
      <form action={action} className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <label className={label}>Token name<input name="name" required maxLength={60} placeholder="Claude" className={input} /></label>
        <Submit className={btnPrimary} pending={pending}>Create token</Submit>
      </form>
      <FormMessage state={state} />
      {token && (
        <div className="grid gap-2 rounded-2xl border border-dashed border-line p-4" role="status">
          <p className="text-sm font-medium">Copy it now. It only shows once!</p>
          <code className="break-all rounded-xl bg-t-grey px-3 py-2 text-xs">{token}</code>
          <button type="button" className={`${btnOutline} justify-self-start`} onClick={async () => { await navigator.clipboard.writeText(token); setCopied(true); }}>
            {copied ? <Check className="size-4 text-olive" aria-hidden /> : <Copy className="size-4" aria-hidden />}{copied ? "Copied" : "Copy token"}
          </button>
        </div>
      )}
      <ul className="grid gap-2">
        {tokens.length === 0 && <li className="text-sm text-muted">No tokens yet.</li>}
        {tokens.map((t) => (
          <li key={t.id} className="flex items-center justify-between gap-3 rounded-2xl bg-t-grey px-4 py-2.5 text-sm">
            <span className="min-w-0">
              <span className="font-medium">{t.name}</span> <span className="font-mono text-xs text-muted">{t.prefix}…</span>
              <span className="block text-xs text-muted">Created {t.createdAt.toLocaleDateString("en-GB")}{t.lastUsedAt ? ` · last used ${t.lastUsedAt.toLocaleDateString("en-GB")}` : " · never used"}</span>
            </span>
            <form action={revokeTokenAction.bind(null, t.id)}><Submit className="min-h-11 px-2 text-sm text-muted hover:text-ink">Revoke</Submit></form>
          </li>
        ))}
      </ul>
    </div>
  );
}
