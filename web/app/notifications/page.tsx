import Link from "next/link";
import { Submit } from "@/components/Submit";
import { requireUser } from "@/lib/server/session";
import { listNotifications } from "@/lib/server/plan-ops";
import { markNotificationsRead } from "@/app/actions/diet";
import { weekLabel } from "@/lib/domain/dates";
import { btnOutline, card } from "@/components/ui";

type P = { by?: string; weekStart?: string; excerpt?: string; title?: string; favs?: number; copies?: number };

function text(type: string, p: P): string {
  const week = p.weekStart ? weekLabel(p.weekStart) : "";
  switch (type) {
    case "plan_shared": return `${p.by ?? "Someone"} shared the plan for ${week}`;
    case "plan_changed": return `${p.by ?? "Someone"} changed the plan for ${week}`;
    case "plan_comment": return `${p.by ?? "Someone"} commented on ${week}: “${p.excerpt ?? ""}”`;
    case "recipe_hidden": return `Your recipe “${p.title ?? "a recipe"}” was hidden after several reports. Edit it, and a person will review it.`;
    case "share_activity": {
      const bits = [p.favs ? `favourited ${p.favs} of your ${p.favs === 1 ? "recipe" : "recipes"}` : "", p.copies ? `copied ${p.copies} of your ${p.copies === 1 ? "version" : "versions"}` : ""].filter(Boolean);
      return `${p.by ?? "Someone"} ${bits.join(" and ") || "looked at your shared recipes"}`;
    }
    case "join_request": return `${p.by ?? "Someone"} used your invite code and is waiting for you to accept them`;
    case "join_accepted": return `${p.by ?? "A member"} accepted you. Welcome to the family!`;
    case "join_declined": return `${p.by ?? "A member"} declined your request to join`;
    default: return "Update";
  }
}

export const metadata = { title: "Notifications", robots: { index: false, follow: false } };

export default async function NotificationsPage() {
  const viewer = await requireUser();
  const list = await listNotifications(viewer.userId);
  return (
    <div className="grid max-w-2xl gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold">Notifications</h1>
        {list.some((n) => !n.readAt) && (
          <form action={markNotificationsRead}><Submit className={btnOutline}>Mark all as read</Submit></form>
        )}
      </header>
      <section className={`${card} grid gap-1 p-2`} aria-label="Notifications">
        {list.length === 0 && <p className="p-3 text-muted">All quiet. Shared plans and edits will show up here.</p>}
        {list.map((n) => {
          const p = n.payload as P;
          return (
            <Link key={n.id} href={p.weekStart ? `/plan/${p.weekStart}` : n.type === "recipe_hidden" || n.type === "share_activity" ? "/recipes?mine=1" : n.type.startsWith("join_") ? "/family" : "/"} className={`flex items-start gap-3 rounded-2xl px-3 py-3 hover:bg-t-grey ${n.readAt ? "" : "font-medium"}`}>
              <span className={`mt-2 size-2 shrink-0 rounded-full ${n.readAt ? "bg-transparent" : "bg-olive"}`} aria-hidden />
              <span className="grid gap-0.5">
                <span>{text(n.type, p)}</span>
                <span className="text-xs text-muted">{n.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Europe/Paris" })}</span>
              </span>
            </Link>
          );
        })}
      </section>
    </div>
  );
}
