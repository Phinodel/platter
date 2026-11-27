import { apiJson, readJson, requireApiViewer } from "@/lib/server/api";
import { loadHousehold } from "@/lib/server/household";
import { patchHousehold } from "@/lib/server/api-household";
import { revalidatePath } from "next/cache";
import { householdProfileMarkdown } from "@/lib/domain/profile";

// Who eats here and what the kitchen can do. `?format=md` returns the same as a readable profile.
export async function GET(request: Request) {
  const v = await requireApiViewer(request);
  if (v instanceof Response) return v;
  const data = await loadHousehold(v.familyId);
  if (new URL(request.url).searchParams.get("format") === "md") {
    return new Response(householdProfileMarkdown(data), { headers: { "content-type": "text/markdown; charset=utf-8", "cache-control": "no-store" } });
  }
  return apiJson(200, data);
}

// Change household settings: rules (fish, meal goal), kitchen, members, leave-out list, pantry, weekly routine items.
export async function PATCH(request: Request) {
  const v = await requireApiViewer(request);
  if (v instanceof Response) return v;
  const raw = await readJson(request);
  if (!raw.ok) return raw.res;
  const res = await patchHousehold(v, raw.body);
  if (res.ok) revalidatePath("/", "layout");
  return res;
}
