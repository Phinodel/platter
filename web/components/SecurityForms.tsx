"use client";
import { useActionState } from "react";
import { Submit } from "@/components/Submit";
import { changePassword, deleteAccount, forgotPassword, resetPassword, type FormResult } from "@/app/actions/account";
import { FormMessage } from "@/components/FormMessage";
import { btnOutline, btnPrimary, input, label } from "@/components/ui";

export function ForgotForm() {
  const [state, action, pending] = useActionState<FormResult, FormData>(forgotPassword, undefined);
  return (
    <form action={action} className="grid gap-3">
      <label className={label}>Email<input name="email" type="email" required autoComplete="email" className={input} /></label>
      <FormMessage state={state} />
      <Submit className={btnPrimary} pending={pending}>Send reset link</Submit>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<FormResult, FormData>(resetPassword, undefined);
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="token" value={token} />
      <label className={label}>New password<input name="password" type="password" required minLength={8} autoComplete="new-password" className={input} /></label>
      <FormMessage state={state} />
      <Submit className={btnPrimary} pending={pending}>Set new password</Submit>
    </form>
  );
}

export function PasswordForm() {
  const [state, action, pending] = useActionState<FormResult, FormData>(changePassword, undefined);
  return (
    <form action={action} className="grid gap-3">
      <label className={label}>Current password<input name="current" type="password" required autoComplete="current-password" className={input} /></label>
      <label className={label}>New password (8+ characters)<input name="next" type="password" required minLength={8} autoComplete="new-password" className={input} /></label>
      <FormMessage state={state} />
      <Submit className={`${btnOutline} justify-self-start`} pending={pending}>Change password</Submit>
    </form>
  );
}

export function DeleteAccountForm() {
  const [state, action, pending] = useActionState<FormResult, FormData>(deleteAccount, undefined);
  return (
    <form action={action} className="grid gap-3">
      <p className="text-sm text-muted">This removes your login, favourites, ratings and comments. If you are the only member of your family, its plans, pantry and household list are deleted too. Recipes you shared stay in the library without your name. It cannot be undone.</p>
      <label className={label}>Your password<input name="password" type="password" required autoComplete="current-password" className={input} /></label>
      <label className={label}>Type DELETE to confirm<input name="confirm" required autoComplete="off" className={input} /></label>
      <FormMessage state={state} />
      <Submit className="inline-flex min-h-11 items-center justify-center justify-self-start rounded-full border border-dot-pink bg-t-pink px-4 text-sm font-medium" pending={pending}>Delete my account</Submit>
    </form>
  );
}
