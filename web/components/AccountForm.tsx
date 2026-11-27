"use client";
import { useActionState } from "react";
import { Submit } from "@/components/Submit";
import { saveAccount, type FormResult } from "@/app/actions/account";
import { FormMessage } from "@/components/FormMessage";
import { btnPrimary, input, label } from "@/components/ui";

export function AccountForm({ name }: { name: string }) {
  const [state, action, pending] = useActionState<FormResult, FormData>(saveAccount, undefined);
  return (
    <form action={action} className="grid gap-3">
      <label className={label}>Display name<input name="name" required defaultValue={name} maxLength={80} className={input} /></label>
      <FormMessage state={state} />
      <Submit className={`${btnPrimary} justify-self-start`} pending={pending}>Save</Submit>
    </form>
  );
}
