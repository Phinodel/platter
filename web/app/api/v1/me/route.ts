import { apiJson, requireApiViewer } from "@/lib/server/api";
import { contributionCount } from "@/lib/server/rewards";
import { nextStar, starsFor } from "@/lib/domain/rewards";

export async function GET(request: Request) {
  const v = await requireApiViewer(request);
  if (v instanceof Response) return v;
  const shared = await contributionCount(v.userId);
  return apiJson(200, { name: v.name, recipesShared: shared, stars: starsFor(shared), nextStar: nextStar(shared) });
}
