import { apiJson, META } from "@/lib/server/api";

// Public: the fixed lists and limits an assistant needs to build a valid recipe.
export const GET = () => apiJson(200, META);
