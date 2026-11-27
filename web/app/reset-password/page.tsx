import Link from "next/link";
import { ResetForm } from "@/components/SecurityForms";
import { card } from "@/components/ui";

export const metadata = { title: "Choose a new password", robots: { index: false, follow: false } };

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const { token, error } = await searchParams;
  return (
    <div className="mx-auto grid max-w-md content-center gap-4 pt-6 md:pt-16">
      <div className={card}>
        <h1 className="mb-4 font-display text-2xl font-semibold">Choose a new password</h1>
        {token && !error ? <ResetForm token={token} /> : (
          <p className="text-sm text-muted">This reset link is not valid any more. <Link className="text-ink underline" href="/forgot-password">Ask for a new one</Link>.</p>
        )}
      </div>
    </div>
  );
}
