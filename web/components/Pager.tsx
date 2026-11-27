"use client";
import Link from "next/link";
import { pageWindow, type PageItem } from "@/lib/domain/pagination";

type Props = { page: number; pages: number; label: string; onSelect?: (n: number) => void; basePath?: string; query?: string };

const base = "inline-flex size-8 items-center justify-center rounded-full text-xs tabular-nums transition";
const idle = `${base} text-muted hover:bg-t-grey hover:text-ink`;
const active = `${base} bg-t-grey font-medium text-ink`;
const off = `${base} text-muted opacity-30`;

// Numbered pages, quiet: plain muted numbers with the current one on a soft pill. Short list on phones (3 numbers) so it never wraps.
export function Pager({ page, pages, label, onSelect, basePath, query = "" }: Props) {
  if (pages <= 1) return null;
  const href = (n: number) => {
    const p = new URLSearchParams(query);
    if (n > 1) p.set("page", String(n));
    const q = p.toString();
    return q ? `${basePath}?${q}` : `${basePath}`;
  };
  const go = (n: number, text: string, cls: string, aria: string, current = false) =>
    onSelect
      ? <button type="button" key={`${aria}-${n}`} onClick={() => onSelect(n)} className={cls} aria-label={aria} aria-current={current ? "page" : undefined}>{text}</button>
      : <Link key={`${aria}-${n}`} href={href(n)} scroll={false} className={cls} aria-label={aria} aria-current={current ? "page" : undefined}>{text}</Link>;
  const arrow = (n: number, text: string, aria: string, enabled: boolean) =>
    enabled ? go(n, text, idle, aria) : <span key={aria} className={off} aria-hidden>{text}</span>;
  const numbers = (items: PageItem[]) =>
    items.map((it, i) => it === "…"
      ? <span key={`gap-${i}`} className="px-1 text-muted" aria-hidden>…</span>
      : go(it, String(it), it === page ? active : idle, `Page ${it}`, it === page));
  return (
    <nav className="flex items-center justify-center gap-1.5" aria-label={label}>
      {arrow(page - 1, "←", "Previous page", page > 1)}
      <span className="flex items-center gap-1.5 sm:hidden">{numbers(pageWindow(page, pages, 3))}</span>
      <span className="hidden items-center gap-1.5 sm:flex">{numbers(pageWindow(page, pages, 7))}</span>
      {arrow(page + 1, "→", "Next page", page < pages)}
    </nav>
  );
}
