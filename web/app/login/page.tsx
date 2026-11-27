import Link from "next/link";
import type { Metadata } from "next";
import { AuthForm } from "@/components/AuthForm";
import { btnOutline, card } from "@/components/ui";

export const metadata: Metadata = { title: "Log in", description: "Log in to Platter to see your family’s plan and shopping list.", robots: { index: false, follow: true } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; reset?: string; deleted?: string; verified?: string }> }) {
  const { next, reset, deleted, verified } = await searchParams;
  const other = next ? `/signup?next=${encodeURIComponent(next)}` : "/signup";
  return (
    <div className="mx-auto grid max-w-md content-center gap-4 pt-6 md:pt-16">
      <div className={card}>
        <h1 className="mb-4 font-display text-2xl font-semibold">Welcome back</h1>
        {reset && <p role="status" className="mb-3 rounded-xl bg-t-sage px-3 py-2 text-sm">Password changed. Log in with the new one.</p>}
        {verified && <p role="status" className="mb-3 rounded-xl bg-t-sage px-3 py-2 text-sm">Email confirmed. Log in to get started.</p>}
        {deleted && <p role="status" className="mb-3 rounded-xl bg-t-sage px-3 py-2 text-sm">Your account has been deleted.</p>}
        <AuthForm mode="login" next={next} />
        <p className="mt-3 text-sm"><Link className="text-muted underline hover:text-ink" href="/forgot-password">Forgot your password?</Link></p>
        <div className="mt-5 grid gap-2 border-t border-line pt-4">
          <p className="font-display text-xl font-semibold">New here?</p>
          <Link className={btnOutline} href={other}>Create an account</Link>
        </div>
      </div>
    </div>
  );
}
