export type ImportedRecipe = {
  title: string;
  servings: number;
  prepMinutes: number;
  instructions: string[];
  ingredients: string[];
};

type Json = Record<string, unknown>;

const JSON_LD = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;

const parseJson = (s: string): unknown[] => {
  try {
    return [JSON.parse(s)];
  } catch {
    return [];
  }
};

const isRecipeType = (type: unknown): boolean =>
  type === "Recipe" || (Array.isArray(type) && type.includes("Recipe"));

const findRecipeNode = (node: unknown): Json | null => {
  if (Array.isArray(node)) return node.map(findRecipeNode).find((r) => r !== null) ?? null;
  if (!node || typeof node !== "object") return null;
  const obj = node as Json;
  return isRecipeType(obj["@type"]) ? obj : findRecipeNode(obj["@graph"]);
};

const flattenInstructions = (v: unknown): string[] => {
  if (!v) return [];
  if (typeof v === "string") return [v.trim()].filter(Boolean);
  if (Array.isArray(v)) return v.flatMap(flattenInstructions);
  if (typeof v !== "object") return [];
  const o = v as Json;
  return flattenInstructions(o.itemListElement ?? o.text ?? o.name);
};

export const parseIsoMinutes = (d: unknown): number => {
  const m = typeof d === "string" ? d.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/) : null;
  return m ? Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
};

const toImported = (r: Json): ImportedRecipe => {
  const yieldNum = parseInt(String(Array.isArray(r.recipeYield) ? r.recipeYield[0] : r.recipeYield ?? ""), 10);
  const prep = parseIsoMinutes(r.totalTime) || parseIsoMinutes(r.cookTime) + parseIsoMinutes(r.prepTime);
  return {
    title: String(r.name ?? "").trim(),
    servings: Number.isFinite(yieldNum) && yieldNum > 0 ? yieldNum : 4,
    prepMinutes: prep,
    instructions: flattenInstructions(r.recipeInstructions),
    ingredients: (Array.isArray(r.recipeIngredient) ? r.recipeIngredient : []).map(String),
  };
};

export const importFromHtml = (html: string): ImportedRecipe | null => {
  const blocks = [...html.matchAll(JSON_LD)].flatMap((m) => parseJson(m[1]));
  const node = blocks.map(findRecipeNode).find((r) => r !== null);
  return node ? toImported(node) : null;
};
