import { requireApiViewer } from "@/lib/server/api";
import { removePlanEntry } from "@/lib/server/api-plan";

export async function DELETE(request: Request, { params }: { params: Promise<{ week: string; id: string }> }) {
  const v = await requireApiViewer(request);
  if (v instanceof Response) return v;
  const { week, id } = await params;
  return removePlanEntry(v, week, id);
}
