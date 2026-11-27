import { recipeHref } from "@/lib/domain/slug";
import { slugOf } from "@/lib/server/slug";
import { UserError } from "@/lib/domain/action-result";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { allow } from "@/lib/server/rate-limit";
import { apiError, apiJson, apiRecipeSchema, issues, readJson, requireApiViewer } from "@/lib/server/api";
import { findMatches, insertRecipe, newIngredientGuard } from "@/lib/server/recipe-write";
import { identicalMatchId } from "@/lib/domain/duplicates";
import { creditFor, isQualifying } from "@/lib/domain/rewards";
import { contributionCount } from "@/lib/server/rewards";
import { expireLibraryFromRoute } from "@/lib/server/library-cache";

const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export async function GET(request: Request) {
  const v = await requireApiViewer(request);
  if (v instanceof Response) return v;
  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit")) || 20));
  const term = like(q);
  const res = await db.execute(sql`
    select r.id, r.slug, r.title, r.type, r.cuisine, r.servings, r.prep_minutes as "prepMinutes",
           r.batch_friendly as "batchFriendly", r.freezer_friendly as "freezerFriendly", r.fridge_days as "fridgeDays", r.cook_with as "cookWith",
           exists(select 1 from recipe_ingredients ri2 join ingredients i2 on i2.id = ri2.ingredient_id where ri2.recipe_id = r.id and i2.contains && array['fish','shellfish']::text[]) as fish
    from recipes r
    where r.archived_at is null and r.hidden_at is null and not r.private
      and (${q} = '' or r.title ilike ${term} or exists (
        select 1 from recipe_ingredients ri join ingredients i on i.id = ri.ingredient_id where ri.recipe_id = r.id and i.name ilike ${term}))
    order by r.title limit ${limit}`);
  const base = url.origin;
  return apiJson(200, { recipes: (res.rows as { id: string; slug: string | null }[]).map(({ slug, ...r }) => ({ ...r, url: `${base}${recipeHref({ id: r.id, slug })}` })) });
}

export async function POST(request: Request) {
  const v = await requireApiViewer(request);
  if (v instanceof Response) return v;
  if (!(await allow(`api-create:${v.userId}`, 60, 3600)) || !(await allow(`api-create-day:${v.userId}`, 200, 86400))) {
    return apiError(429, "rate_limited", "Recipe limit reached (60 per hour, 200 per day). Try again later.");
  }
  const raw = await readJson(request);
  if (!raw.ok) return raw.res;
  const parsed = apiRecipeSchema.safeParse(raw.body);
  if (!parsed.success) return apiError(422, "invalid_recipe", "The recipe does not match the rules. See details.", { details: issues(parsed.error) });
  const { onDuplicate, ...draft } = parsed.data;

  const matches = await findMatches(draft);
  if (matches.length && onDuplicate === "ask") {
    return apiError(409, "possible_duplicate", "Similar recipes already exist. Tell the user, then retry with onDuplicate \"skip\" (use the existing one) or \"variant\" (save as another version).", { matches: matches.slice(0, 3) });
  }
  if (matches.length && onDuplicate === "skip") return apiJson(200, { skipped: true, existing: matches[0], url: `${new URL(request.url).origin}${recipeHref({ id: matches[0].id, slug: await slugOf(matches[0].id) })}` });

  let id: string;
  try {
    id = await insertRecipe(draft, v.familyId, v.userId, matches.length ? (identicalMatchId(matches) ?? matches[0].id) : null, creditFor(v.name, draft.shareFullName), newIngredientGuard(v.userId));
  } catch (e) {
    if (e instanceof UserError) return apiError(422, "too_many_new_ingredients", e.message);
    throw e;
  }
  expireLibraryFromRoute();
  const counts = isQualifying({ ingredientCount: draft.ingredients.length, stepCount: draft.instructions.length });
  return apiJson(201, {
    id, url: `${new URL(request.url).origin}${recipeHref({ id, slug: await slugOf(id) })}`, countsTowardRewards: counts,
    recipesShared: await contributionCount(v.userId),
    ...(counts ? {} : { warning: "Needs 3+ ingredients and 2+ steps to count toward rewards." }),
  });
}
