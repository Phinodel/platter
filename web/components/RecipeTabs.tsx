import Link from "next/link";

const tab = (on: boolean) => `inline-flex min-h-9 items-center rounded-full px-4 ${on ? "bg-olive text-on-olive" : "text-muted"}`;

// The pill nav shared by the recipe list and the seasonal calendar. The "My recipes" count is shown when known.
export function RecipeTabs({ active, mineCount }: { active: "all" | "mine" | "seasons"; mineCount?: number }) {
  return (
    <nav className="flex w-fit max-w-full flex-wrap rounded-full border border-line p-1 text-sm" aria-label="Recipe views">
      <Link href="/recipes" aria-current={active === "all" ? "page" : undefined} className={tab(active === "all")}>All recipes</Link>
      <Link href="/recipes?mine=1" aria-current={active === "mine" ? "page" : undefined} className={tab(active === "mine")}>My recipes{mineCount === undefined ? "" : ` (${mineCount})`}</Link>
      <Link href="/seasons" aria-current={active === "seasons" ? "page" : undefined} className={tab(active === "seasons")}>Seasonal calendar</Link>
    </nav>
  );
}
