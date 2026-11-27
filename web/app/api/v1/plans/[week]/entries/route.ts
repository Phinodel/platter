import { readJson, requireApiViewer } from "@/lib/server/api";
import { addPlanEntry } from "@/lib/server/api-plan";

export async function POST(request: Request, { params }: { params: Promise<{ week: string }> }) {
  const v = await requireApiViewer(request);
  if (v instanceof Response) return v;
  const raw = await readJson(request);
  if (!raw.ok) return raw.res;
  return addPlanEntry(v, (await params).week, raw.body);
}
