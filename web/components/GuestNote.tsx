import Link from "next/link";

export function GuestNote({ text }: { text: string }) {
  return (
    <p className="text-sm text-muted">
      {text} <Link href="/signup" className="text-ink underline">Create an account</Link>
    </p>
  );
}
