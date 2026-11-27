"use client";
import Link from "next/link";
import { btnOutline, btnPrimary, card } from "@/components/ui";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section className={`${card} mx-auto grid max-w-lg gap-4`} role="alert">
      <h1 className="font-display text-2xl font-semibold">Oops, that didn’t go to plan</h1>
      <p className="text-muted">Something tripped over itself, but nothing was lost. Give it another go?</p>
      <div className="flex flex-wrap gap-2">
        <button onClick={reset} className={btnPrimary}>Try again</button>
        <Link href="/" className={btnOutline}>Home</Link>
      </div>
    </section>
  );
}
