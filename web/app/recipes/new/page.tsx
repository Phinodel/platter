import { requireUser } from "@/lib/server/session";
import { ingredientNames } from "@/lib/server/queries";
import { contributionCount } from "@/lib/server/rewards";
import { CUSTOMISE_NEED, initialsOf, nextStar } from "@/lib/domain/rewards";
import Link from "next/link";
import { LinkRecipeForm } from "@/components/LinkRecipeForm";
import { RecipeForm } from "@/components/RecipeForm";

export const metadata = { title: "New recipe", robots: { index: false, follow: false } };

export default async function NewRecipePage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const { mode } = await searchParams;
  const viewer = await requireUser();
  const shared = await contributionCount(viewer.userId);
  const next = nextStar(shared);
  const names = await ingredientNames();
  if (mode === "link") {
    return (
      <div className="grid max-w-3xl gap-6">
        <div>
          <h1 className="font-display text-3xl font-semibold">Save a link</h1>
          <p className="text-sm text-muted">Found a recipe in a video or a social post? Keep it here as a private reference. Prefer a full recipe? <Link href="/recipes/new" className="underline">Add one instead</Link>.</p>
        </div>
        <LinkRecipeForm />
      </div>
    );
  }
  return (
    <div className="grid max-w-6xl gap-6">
      <div>
        <h1 className="font-display text-3xl font-semibold">Add a recipe</h1>
        <p className="text-sm text-muted">Only have a video or a post? <Link href="/recipes/new?mode=link" className="underline">Save the link instead</Link> (private, just for you and your family).</p>
        {next && <p className="text-sm text-muted">{shared} shared so far. {next.remaining} more complete {next.remaining === 1 ? "recipe" : "recipes"} for your {next.stars === 1 ? "first star" : `star number ${next.stars}`}. Thank you for feeding the library!</p>}
      </div>
      <RecipeForm mode="new" names={names} initials={initialsOf(viewer.name)} fullName={viewer.name} canCustomise={shared >= CUSTOMISE_NEED} />
    </div>
  );
}
