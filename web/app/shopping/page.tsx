import { redirect } from "next/navigation";
import { getFamily, workingWeek } from "@/lib/server/queries";
import { requireViewer } from "@/lib/server/session";

export default async function ShoppingRedirect() {
  const viewer = await requireViewer();
  const fam = await getFamily(viewer.familyId);
  redirect(`/plan/${await workingWeek(viewer.familyId, fam.weekStartDay)}/shopping`);
}
