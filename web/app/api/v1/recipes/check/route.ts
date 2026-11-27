import { allow } from "@/lib/server/rate-limit";
import { apiError, apiJson, apiRecipeSchema, issues, readJson, requireApiViewer } from "@/lib/server/api";
import { findMatches } from "@/lib/server/recipe-write";
import { isQualifying } from "@/lib/domain/rewards";

// Dry run: validates a recipe and lists likely duplicates. Writes nothing.
export async function POST(request: Request) {
  const v = await requireApiViewer(request);
  if (v instanceof Response) return v;
  if (!(await allow(`api-check:${v.userId}`, 120, 3600))) return apiError(429, "rate_limited", "Too many checks. Wait and retry.");
  const raw = await readJson(request);
  if (!raw.ok) return raw.res;
  const parsed = apiRecipeSchema.safeParse(raw.body);
  if (!parsed.success) return apiError(422, "invalid_recipe", "The recipe does not match the rules. See details.", { details: issues(parsed.error) });
  const matches = await findMatches(parsed.data);
  return apiJson(200, {
    valid: true, duplicates: matches.slice(0, 3),
    countsTowardRewards: isQualifying({ ingredientCount: parsed.data.ingredients.length, stepCount: parsed.data.instructions.length }),
  });
}
