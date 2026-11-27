import type { FormResult } from "@/app/actions/account";

export function FormMessage({ state }: { state: FormResult | { token: string } | undefined }) {
  if (!state) return null;
  if ("error" in state) return <p role="alert" className="rounded-xl bg-t-pink px-3 py-2 text-sm">{state.error}</p>;
  if ("notice" in state) return <p role="status" className="rounded-xl bg-t-sage px-3 py-2 text-sm">{state.notice}</p>;
  return null;
}
