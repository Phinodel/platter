import Link from "next/link";
import { ForgotForm } from "@/components/SecurityForms";
import { card } from "@/components/ui";

export const metadata = { title: "Forgot password", robots: { index: false, follow: false } };

export default function ForgotPage() {
  return (
    <div className="mx-auto grid max-w-md content-center gap-4 pt-6 md:pt-16">
      <div className={card}>
        <h1 className="mb-2 font-display text-2xl font-semibold">Forgot your password?</h1>
        <p className="mb-4 text-sm text-muted">Happens to everyone. Enter your email and we’ll send a link to pick a new one.</p>
        <ForgotForm />
        <p className="mt-4 text-sm text-muted"><Link className="text-ink underline" href="/login">Back to log in</Link></p>
      </div>
    </div>
  );
}
