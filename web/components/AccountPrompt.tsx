import Link from "next/link";
import { btnOutline, btnPrimary, card } from "@/components/ui";

export function AccountPrompt({ title, body }: { title: string; body: string }) {
  return (
    <section className={`${card} grid max-w-lg gap-4`}>
      <h1 className="font-display text-2xl font-semibold">{title}</h1>
      <p className="text-muted">{body}</p>
      <div className="flex flex-wrap gap-2">
        <Link href="/signup" className={btnPrimary}>Create account</Link>
        <Link href="/login" className={btnOutline}>Log in</Link>
      </div>
    </section>
  );
}
