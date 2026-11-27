import Link from "next/link";
import { VerifyForm } from "@/components/VerifyForm";
import { card } from "@/components/ui";

export const metadata = { title: "Confirm your email", robots: { index: false, follow: false } };

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ email?: string; next?: string }> }) {
  const { email = "", next = "/" } = await searchParams;
  return (
    <div className="mx-auto grid max-w-md content-center gap-4 pt-6 md:pt-16">
      <div className={card}>
        <h1 className="mb-2 font-display text-2xl font-semibold">Check your inbox</h1>
        <p className="mb-4 text-sm text-muted">
          {email ? <>We sent a 6-digit code to <strong className="font-medium text-ink">{email}</strong>.</> : "We sent a 6-digit code to your email address."} Type it below. It stays valid for 10 minutes.
        </p>
        <VerifyForm email={email} next={next.startsWith("/") && !next.startsWith("//") ? next : "/"} />
        <p className="mt-4 text-sm text-muted">Wrong address? <Link className="text-ink underline" href="/signup">Start again</Link></p>
      </div>
    </div>
  );
}
