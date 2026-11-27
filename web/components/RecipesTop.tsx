import Link from "next/link";
import { RecipeTabs } from "@/components/RecipeTabs";
import { ShareLinkButton } from "@/components/ShareLinkButton";
import { btnPrimary } from "@/components/ui";

// The top of every recipes view (all, mine, seasonal calendar): the title, the counts, the main actions and the view tabs.
export function RecipesTop({ active, guest, total, mineCount }: { active: "all" | "mine" | "seasons"; guest: boolean; total: number; mineCount: number }) {
  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">Recipes</h1>
          <p className="text-sm text-muted">{total} recipes to cook from{guest ? "" : ` · ${mineCount} from you`}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!guest && <ShareLinkButton />}
          {guest ? <Link href="/signup" className={btnPrimary}>Sign up to add recipes</Link> : <Link href="/recipes/new" className={btnPrimary}>Add a recipe</Link>}
        </div>
      </header>
      <RecipeTabs active={active} mineCount={guest ? undefined : mineCount} />
    </>
  );
}
