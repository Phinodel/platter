import { currentUserOrNull, requireUser } from "@/lib/server/session";
import { exportAccountData } from "@/lib/server/export";
import { allow } from "@/lib/server/rate-limit";

// "Download my data": one JSON file with everything stored about the person and their family.
export async function GET() {
  if (!(await currentUserOrNull())) return Response.json({ error: "Log in first" }, { status: 401 });
  const viewer = await requireUser();
  if (!(await allow(`export:${viewer.userId}`, 10, 3600))) return Response.json({ error: "Too many downloads. Try again later." }, { status: 429 });
  const body = await exportAccountData(viewer.userId, viewer.familyId);
  return new Response(JSON.stringify(body, null, 2), {
    headers: { "content-type": "application/json", "cache-control": "no-store", "content-disposition": `attachment; filename=platter-my-data-${new Date().toISOString().slice(0, 10)}.json` },
  });
}
