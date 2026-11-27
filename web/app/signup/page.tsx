import Link from "next/link";
import type { Metadata } from "next";
import { AuthForm } from "@/components/AuthForm";
import { card } from "@/components/ui";

export const metadata: Metadata = {
  title: "Create account",
  description: "Create a Platter account to save your family's plans and get the shopping list.",
};

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const other = next ? `/login?next=${encodeURIComponent(next)}` : "/login";
  return (
    <div className="mx-auto grid max-w-md content-center gap-4 pt-6 md:pt-16">
      <div className={card}>
        <h1 className="mb-4 font-display text-2xl font-semibold">Let’s get you set up</h1>
        <AuthForm mode="signup" next={next} />
        <p className="mt-3 text-xs text-muted">By creating an account you agree to how we handle your data, described on the <Link className="underline" href="/privacy">privacy page</Link>.</p>
        <p className="mt-3 text-sm text-muted">Been here before? <Link className="text-ink underline" href={other}>Log in</Link></p>
      </div>
    </div>
  );
}
