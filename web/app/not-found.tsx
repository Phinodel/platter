import Link from "next/link";
import { btnOutline, btnPrimary, card } from "@/components/ui";

export const metadata = { title: "Not found" };

export default function NotFound() {
  return (
    <section className={`${card} mx-auto grid max-w-lg gap-4`}>
      <h1 className="font-display text-2xl font-semibold">This page wandered off</h1>
      <p className="text-muted">The link may be old, or the recipe or invite is gone.</p>
      <div className="flex flex-wrap gap-2">
        <Link href="/" className={btnPrimary}>Home</Link>
        <Link href="/recipes" className={btnOutline}>Recipes</Link>
      </div>
    </section>
  );
}
