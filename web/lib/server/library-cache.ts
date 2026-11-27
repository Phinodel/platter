import "server-only";
import { revalidateTag, updateTag } from "next/cache";
import { LIBRARY_TAG } from "@/lib/server/queries";

// After any recipe or ingredient write. Server Actions see their own change at once; route handlers expire it now too.
export const expireLibraryFromAction = () => updateTag(LIBRARY_TAG);
export const expireLibraryFromRoute = () => revalidateTag(LIBRARY_TAG, { expire: 0 });
