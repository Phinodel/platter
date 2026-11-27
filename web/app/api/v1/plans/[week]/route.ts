import { requireApiViewer } from "@/lib/server/api";
import { readPlan } from "@/lib/server/api-plan";

export async function GET(request: Request, { params }: { params: Promise<{ week: string }> }) {
  const v = await requireApiViewer(request);
  if (v instanceof Response) return v;
  return readPlan(v, (await params).week);
}
