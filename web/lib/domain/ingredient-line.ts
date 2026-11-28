import { UNITS, type Unit } from "@/lib/domain/lists";

export type ParsedLine = { quantity: number | null; unit: Unit | null; name: string; note: string | null };

const FRACTIONS: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75 };

export const parseQty = (tok: string): number | null => {
  if (tok in FRACTIONS) return FRACTIONS[tok];
  if (/^\d+\/\d+$/.test(tok)) {
    const [a, b] = tok.split("/").map(Number);
    return b ? a / b : null;
  }
  return /^\d+(?:[.,]\d+)?$/.test(tok) ? Number(tok.replace(",", ".")) : null;
};

const ALIASES: Record<string, Unit> = {
  tablespoon: "tbsp", tablespoons: "tbsp", tbsps: "tbsp", teaspoon: "tsp", teaspoons: "tsp", tsps: "tsp",
  gram: "g", grams: "g", kilogram: "kg", kilograms: "kg", kilo: "kg", kilos: "kg",
  litre: "l", litres: "l", liter: "l", liters: "l", millilitre: "ml", millilitres: "ml", milliliter: "ml", milliliters: "ml",
};

// Non-metric amounts are converted when read in, because the app only knows metric units.
const CONVERT: Record<string, { unit: Unit; factor: number }> = {
  cup: { unit: "ml", factor: 240 }, cups: { unit: "ml", factor: 240 },
  oz: { unit: "g", factor: 28 }, ounce: { unit: "g", factor: 28 }, ounces: { unit: "g", factor: 28 },
  lb: { unit: "g", factor: 454 }, lbs: { unit: "g", factor: 454 }, pound: { unit: "g", factor: 454 }, pounds: { unit: "g", factor: 454 },
};

export const matchUnit = (tok: string): Unit | null => {
  const t = tok.toLowerCase().replace(/\.$/, "");
  if (ALIASES[t]) return ALIASES[t];
  const candidates = [t, t.replace(/s$/, ""), t.replace(/es$/, "")];
  return (UNITS.find((u) => candidates.includes(u)) as Unit | undefined) ?? null;
};

const dropLeading = (words: string[], word: string): string[] => (words[0] === word ? words.slice(1) : words);

const isUnitWord = (w: string) => matchUnit(w) !== null || w.toLowerCase().replace(/\.$/, "") in CONVERT;

// "400g" -> "400 g", "1½" -> "1 ½"
const splitAttached = (words: string[]): string[] => {
  const m = /^(\d+(?:[.,]\d+)?)([^\d\s.,/]+)$/.exec(words[0] ?? "");
  if (!m) return words;
  if (m[2] in FRACTIONS || isUnitWord(m[2])) return [m[1], m[2], ...words.slice(1)];
  return words;
};

export const parseLine = (text: string): ParsedLine | null => {
  const trimmed = text.trim();
  if (!trimmed) return null;
  // A comma between digits is a decimal comma ("1,5 l"), anything else starts the note ("2 leeks, sliced").
  const comma = trimmed.search(/(?<!\d),|,(?!\d)/);
  const main = (comma > 0 ? trimmed.slice(0, comma) : trimmed).trim();
  const note = comma > 0 ? trimmed.slice(comma + 1).trim() || null : null;
  let words = splitAttached(main.split(/\s+/));
  let quantity = parseQty(words[0]);
  let rest = quantity === null ? words : words.slice(1);
  if (quantity !== null && Number.isInteger(quantity) && rest[0] && /^(\d+\/\d+|[½¼¾])$/.test(rest[0])) {
    quantity += parseQty(rest[0]) ?? 0; // "1 1/2 cups"
    rest = rest.slice(1);
  }
  const afterQty = quantity === null ? words : dropLeading(rest, "x");
  const word = quantity !== null && afterQty.length > 1 ? afterQty[0] : null;
  const conv = word ? CONVERT[word.toLowerCase().replace(/\.$/, "")] : undefined;
  const unitWord = conv ? conv.unit : word ? matchUnit(word) : null;
  if (conv && quantity !== null) quantity = Math.round(quantity * conv.factor);
  const afterUnit = unitWord ? dropLeading(afterQty.slice(1), "of") : afterQty;
  const unit = quantity === null ? null : (unitWord ?? "piece");
  words = afterUnit;
  return { ...canonicalIngredient({ quantity, unit, name: words.join(" ") || main }), note };
};

export const normaliseName = (name: string): string => name.trim().toLowerCase().replace(/\s+/g, " ");

export const nameCandidates = (name: string): string[] => {
  const n = normaliseName(name);
  return [...new Set([n, n.replace(/es$/, ""), n.replace(/s$/, "")])];
};

// One ingredient, one name: "garlic clove" is garlic counted in cloves, "cm ginger" is ginger (about 5 g a cm) and
// "tbsp dill" is dill by the spoon. Without this the same thing lands on the shopping list twice and "leave out garlic" misses half of it.
export const canonicalIngredient = <T extends { name: string; quantity: number | null; unit: Unit | null }>(r: T): T => {
  const name = normaliseName(r.name);
  const counted = !r.unit || r.unit === "piece";
  let m;
  if (counted && (m = /^(garlic) cloves?$/.exec(name))) return { ...r, name: m[1], unit: "clove" };
  if (counted && (m = /^(tsp|tbsp) (.+)$/.exec(name))) return { ...r, name: m[2], unit: m[1] as Unit };
  if ((m = /^cm (.+)$/.exec(name))) return { ...r, name: m[1], quantity: r.quantity === null ? null : r.quantity * 5, unit: r.quantity === null ? r.unit : "g" };
  return r;
};
