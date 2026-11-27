"use client";
import { useActionState } from "react";
import { Submit } from "@/components/Submit";
import { resendEmailCode, verifyEmailCode, type FormResult } from "@/app/actions/account";
import { FormMessage } from "@/components/FormMessage";
import { btnOutline, btnPrimary, input, label } from "@/components/ui";

export function VerifyForm({ email, next }: { email: string; next: string }) {
  const [state, verify, pending] = useActionState<FormResult, FormData>(verifyEmailCode, undefined);
  const [sent, resend, sending] = useActionState<FormResult, FormData>(resendEmailCode, undefined);
  return (
    <div className="grid gap-4">
      <form action={verify} className="grid gap-3">
        <input type="hidden" name="next" value={next} />
        {email ? <input type="hidden" name="email" value={email} /> : (
          <label className={label}>Email<input name="email" type="email" required autoComplete="email" className={input} /></label>
        )}
        <label className={label}>6-digit code
          <input name="otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" maxLength={12} required autoFocus placeholder="000000" className={`${input} text-center font-mono text-2xl tracking-[0.4em]`} />
        </label>
        <FormMessage state={state} />
        <Submit className={btnPrimary} pending={pending}>Confirm my email</Submit>
      </form>
      <form action={resend} className="grid gap-2 border-t border-line pt-4">
        {email ? <input type="hidden" name="email" value={email} /> : null}
        <p className="text-sm text-muted">No email? Check the spam folder, or</p>
        <FormMessage state={sent} />
        <Submit className={`${btnOutline} justify-self-start`} pending={sending} disabled={!email}>Send a new code</Submit>
      </form>
    </div>
  );
}
