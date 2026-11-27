"use client";
import { useActionState } from "react";
import { Submit } from "@/components/Submit";
import { signIn, signUp, type FormResult } from "@/app/actions/account";
import { FormMessage } from "@/components/FormMessage";
import { btnPrimary, input, label } from "@/components/ui";

export function AuthForm({ mode, next }: { mode: "login" | "signup"; next?: string }) {
  const action = mode === "login" ? signIn : signUp;
  const [state, formAction, pending] = useActionState<FormResult, FormData>(action, undefined);
  return (
    <form action={formAction} className="grid gap-3">
      <input type="hidden" name="next" value={next ?? "/"} />
      {mode === "signup" && (
        <label className={label}>Your name<input name="name" required maxLength={80} className={input} autoComplete="name" /></label>
      )}
      <label className={label}>Email<input name="email" type="email" required className={input} autoComplete="email" /></label>
      <label className={label}>Password<input name="password" type="password" required minLength={8} className={input} autoComplete={mode === "login" ? "current-password" : "new-password"} /></label>
      <FormMessage state={state} />
      <Submit className={btnPrimary} pending={pending}>{mode === "login" ? "Log in" : "Create account"}</Submit>
    </form>
  );
}
