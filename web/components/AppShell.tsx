import { contributionCount } from "@/lib/server/rewards";
import { starsFor } from "@/lib/domain/rewards";
import { Nav } from "@/components/Nav";
import { unreadCount } from "@/lib/server/plan-ops";
import { currentUserOrNull, requireViewer } from "@/lib/server/session";
import { isAdminEmail } from "@/lib/server/admin";
import { Toaster } from "@/components/Toaster";

export async function AppShell({ children }: { children: React.ReactNode }) {
  const viewer = await requireViewer();
  const initials = viewer.name.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
  const [unread, shared] = viewer.guest ? [0, 0] : await Promise.all([unreadCount(viewer.userId), contributionCount(viewer.userId)]);
  return (
    <>
      <a href="#main" className="skip-link">Skip to content</a>
      <Nav name={viewer.name} initials={initials} unread={unread} guest={viewer.guest} stars={starsFor(shared)} admin={!viewer.guest && isAdminEmail((await currentUserOrNull())?.email)} />
      <main id="main" tabIndex={-1} className="mx-auto max-w-[1320px] px-4 pb-32 pt-6 md:px-8 md:pb-16">{children}</main>
      <Toaster />
    </>
  );
}
