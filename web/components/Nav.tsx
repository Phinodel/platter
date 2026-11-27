"use client";
import Link from "next/link";
import { Submit } from "@/components/Submit";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { Bell, Home, ShoppingCart, BookOpen, CalendarDays, ChevronDown, Info } from "lucide-react";
import { signOut } from "@/app/actions/account";
import { Stars } from "@/components/Stars";
import { btnOutline } from "@/components/ui";

const links = [
  { href: "/", label: "Home", icon: Home, match: (p: string) => p === "/" },
  { href: "/plan", label: "Plan", icon: CalendarDays, match: (p: string) => p.startsWith("/plan") && !p.endsWith("/shopping") },
  { href: "/shopping", label: "Shopping", icon: ShoppingCart, match: (p: string) => p.endsWith("/shopping") },
  { href: "/recipes", label: "Recipes", icon: BookOpen, match: (p: string) => p.startsWith("/recipes") || p.startsWith("/seasons") },
  { href: "/about", label: "About", icon: Info, match: (p: string) => p.startsWith("/about") || p.startsWith("/privacy") },
];

export function Nav({ name, initials, unread, guest, stars, admin }: { name: string; initials: string; unread: number; guest: boolean; stars: number; admin: boolean }) {
  const path = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);

  // The account menu closes when you click or tap anywhere else, press Escape, or go to another page.
  useEffect(() => {
    const close = () => menu.current?.removeAttribute("open");
    const outside = (e: PointerEvent) => { if (menu.current?.open && !menu.current.contains(e.target as Node)) close(); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", esc); };
  }, []);
  useEffect(() => { menu.current?.removeAttribute("open"); }, [path]);
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1320px] items-center gap-4 px-4 py-3 md:px-8">
          <Link href="/" className="flex min-h-11 items-center gap-2 font-display text-lg font-semibold">
            <span className="flex gap-1" aria-hidden><span className="size-2.5 rounded-full bg-dot-orange" /><span className="size-2.5 rounded-full bg-dot-blue" /><span className="size-2.5 rounded-full bg-dot-sage" /></span>
            Platter
          </Link>
          <nav className="hidden gap-1 md:flex" aria-label="Main">
            {links.map((l) => (
              <Link key={l.href} href={l.href} aria-current={l.match(path) ? "page" : undefined} className="inline-flex min-h-11 items-center px-4 text-sm">
                {/* the hidden bold copy keeps the width the same, so nothing shifts when a link turns bold */}
                <span className="inline-grid">
                  <span className="invisible col-start-1 row-start-1 font-bold" aria-hidden>{l.label}</span>
                  <span className={`col-start-1 row-start-1 transition-[color,font-weight] duration-200 ${l.match(path) ? "font-bold text-olive" : "font-medium text-muted hover:text-ink"}`}>{l.label}</span>
                </span>
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {guest ? (
              <>
                <Link href="/login" className={btnOutline}>Log in</Link>
              </>
            ) : (
              <>
                <details ref={menu} className="relative">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-full border border-line bg-card py-1 pl-1 pr-3 text-sm [&::-webkit-details-marker]:hidden">
                    <span className="grid size-8 place-items-center rounded-full bg-t-sage font-semibold">{initials}</span>
                    <span className="sr-only max-w-[10rem] truncate sm:not-sr-only">{name}</span>
                    <Stars count={stars} />
                    <ChevronDown className="size-4 text-muted" aria-hidden />
                  </summary>
                  <div className="absolute right-0 z-40 mt-2 grid w-64 gap-1 rounded-2xl border border-line bg-card p-2 shadow-[var(--shadow)]">
                    <Link className="rounded-xl px-3 py-2.5 hover:bg-t-grey" href="/settings">Account settings</Link>
                    <Link className="rounded-xl px-3 py-2.5 hover:bg-t-grey" href="/family">Family & household</Link>
                                        {admin && <Link className="rounded-xl px-3 py-2.5 hover:bg-t-grey" href="/admin">Reported recipes</Link>}
                    <form action={signOut}><Submit className="w-full rounded-xl px-3 py-2.5 text-left hover:bg-t-grey">Sign out</Submit></form>
                  </div>
                </details>
                <Link href="/notifications" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} className="relative grid size-11 place-items-center rounded-full border border-line bg-card text-muted">
                  <Bell className="size-5" aria-hidden />
                  {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-olive px-1 text-[11px] font-semibold text-on-olive">{unread > 9 ? "9+" : unread}</span>}
                </Link>
              </>
            )}
          </div>
        </div>
      </header>
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] md:hidden" aria-label="Main">
        {links.map((l) => {
          const Icon = l.icon;
          const on = l.match(path);
          return (
            <Link key={l.href} href={l.href} aria-current={on ? "page" : undefined} className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs ${on ? "font-semibold text-olive" : "text-muted"}`}>
              {/* the active tab gets a soft pill behind a bolder icon, so it reads without relying on colour alone */}
              <span className={`grid h-8 w-14 place-items-center rounded-full transition-colors duration-200 ${on ? "bg-t-olive" : ""}`}>
                <Icon className="size-5" strokeWidth={on ? 2.5 : 2} aria-hidden />
              </span>
              {l.label === "Shopping" ? "Shop" : l.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
