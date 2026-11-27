import type { Unit } from "@/lib/domain/lists";

// Rough protein per 100 g (as used in a recipe: dry pasta and rice, raw meat) and a typical weight for one piece.
// First match wins, so specific names come before general ones. This is an estimate for planning, not nutrition advice.
type Rule = { re: RegExp; protein: number; piece?: number; not?: RegExp };
const RULES: Rule[] = [
  { re: /protein powder|whey/, protein: 80 },
  { re: /chicken breast/, protein: 23, piece: 150 }, { re: /chicken thigh|chicken leg|drumstick/, protein: 19, piece: 120 }, { re: /chicken|poulet/, protein: 21 },
  { re: /turkey/, protein: 22 }, { re: /duck/, protein: 19 }, { re: /beef mince|ground beef|minced beef|beef|steak/, protein: 20 }, { re: /pork|gammon/, protein: 20 },
  { re: /bacon|lardon|pancetta/, protein: 15 }, { re: /ham|prosciutto/, protein: 19 }, { re: /sausage/, protein: 13, piece: 80 }, { re: /chorizo|salami/, protein: 24 },
  { re: /lamb|mutton/, protein: 19 }, { re: /veal/, protein: 20 }, { re: /minced?\b|mince/, protein: 19 },
  { re: /salmon|trout|mackerel|sardine|herring/, protein: 20 }, { re: /tuna/, protein: 24, piece: 110 }, { re: /cod|haddock|hake|pollock|sea bass|plaice|white fish|fish fillet|fish/, protein: 18 },
  { re: /anchov/, protein: 25 }, { re: /prawn|shrimp|crab|scallop|mussel|squid/, protein: 18 },
  { re: /egg white/, protein: 11 }, { re: /\begg/, protein: 12.5, piece: 55, not: /eggplant|egg-free|noodle/ },
  { re: /tofu/, protein: 12 }, { re: /tempeh/, protein: 19 }, { re: /seitan/, protein: 25 }, { re: /edamame/, protein: 11 },
  { re: /(tinned|canned|cooked) (lentil|chickpea|bean)|(lentil|chickpea|bean)s? \((tinned|canned)\)/, protein: 8, piece: 240 },
  { re: /lentil/, protein: 25 }, { re: /chickpea|chick pea/, protein: 19 }, { re: /kidney bean|black bean|cannellini|butter bean|haricot|borlotti|beans?\b/, protein: 7, piece: 240, not: /green bean|runner bean|french bean|broad bean/ },
  { re: /green bean|runner bean|french bean/, protein: 1.8 }, { re: /\bpeas?\b/, protein: 5 },
  { re: /quinoa/, protein: 14 }, { re: /couscous/, protein: 13 }, { re: /pasta|spaghetti|penne|fusilli|macaroni|lasagne|noodle|tagliatelle|linguine|orzo/, protein: 12 },
  { re: /rice/, protein: 7 }, { re: /oats?\b|porridge/, protein: 13 }, { re: /flour|breadcrumb|panko/, protein: 11 }, { re: /tortilla|wrap/, protein: 8, piece: 60 }, { re: /bread|baguette|pitta|naan|roll|bun/, protein: 9, piece: 35 },
  { re: /skyr/, protein: 11 }, { re: /greek yogh?urt|fromage blanc|quark/, protein: 9 }, { re: /cottage cheese/, protein: 11 }, { re: /yogh?urt/, protein: 4 },
  { re: /parmesan|grana/, protein: 36 }, { re: /gruy[eè]re|emmental|comt[eé]|cheddar|edam|gouda|manchego/, protein: 26 }, { re: /mozzarella|halloumi/, protein: 22 }, { re: /feta/, protein: 14 },
  { re: /ricotta/, protein: 11 }, { re: /mascarpone/, protein: 4.5 }, { re: /cream cheese|soft cheese/, protein: 6 }, { re: /goat/, protein: 20 }, { re: /cheese/, protein: 22 },
  { re: /buttermilk|milk/, protein: 3.4, not: /coconut|oat milk|almond milk|rice milk|chocolate/ }, { re: /cream/, protein: 2, not: /cream cheese|coconut/ }, { re: /butter/, protein: 0.9, not: /peanut|bean|nut butter|almond butter/ },
  { re: /peanut butter|peanut/, protein: 25 }, { re: /almond butter|almond/, protein: 21 }, { re: /walnut|hazelnut|pecan/, protein: 15 }, { re: /cashew/, protein: 18 }, { re: /pistachio/, protein: 20 },
  { re: /pumpkin seed|pepitas/, protein: 30 }, { re: /sunflower seed/, protein: 21 }, { re: /chia|flax|linseed/, protein: 17 }, { re: /sesame|tahini/, protein: 18 }, { re: /cocoa|cacao/, protein: 20 },
  { re: /potato/, protein: 2 }, { re: /sweetcorn|corn/, protein: 3.3 }, { re: /spinach/, protein: 2.9 }, { re: /kale/, protein: 4 }, { re: /broccoli/, protein: 2.8 }, { re: /mushroom/, protein: 3 },
  { re: /cauliflower|cabbage|leek|courgette|zucchini|aubergine|carrot|celery|fennel|pepper|tomato|squash|pumpkin|beetroot|turnip|onion|lettuce|cucumber|asparagus/, protein: 1.2 },
  { re: /banana/, protein: 1.1, piece: 120 }, { re: /apple|pear|orange|lemon|berry|berries|fruit/, protein: 0.6 },
  { re: /coconut milk|coconut cream/, protein: 2 }, { re: /stock|bouillon/, protein: 0.5 }, { re: /tomato pur[eé]e|tomato paste/, protein: 4.3 },
];

export const inferProtein = (name: string): { protein: number | null; piece: number | null } => {
  const n = name.toLowerCase();
  const rule = RULES.find((r) => r.re.test(n) && !(r.not?.test(n)));
  return rule ? { protein: rule.protein, piece: rule.piece ?? null } : { protein: null, piece: null };
};

const SPOON_GRAMS: Partial<Record<Unit, number>> = { tsp: 5, tbsp: 15, pinch: 0.4 };

// Grams of an ingredient line, or null when it cannot be told (a "piece" with no known weight).
export const gramsOf = (quantity: number | null, unit: Unit | null, pieceGrams: number | null): number | null => {
  if (quantity === null) return null;
  if (unit === "g" || unit === "ml") return quantity;
  if (unit === "kg" || unit === "l") return quantity * 1000;
  if (unit && SPOON_GRAMS[unit] !== undefined) return quantity * SPOON_GRAMS[unit]!;
  return pieceGrams ? quantity * pieceGrams : null;
};

export type ProteinLine = { quantity: number | null; unit: Unit | null; proteinPer100g: number | null; pieceGrams: number | null; category: string; optional?: boolean };

// Grams of protein per portion, or null when the data is too patchy to say anything honest.
export const estimateProtein = (lines: readonly ProteinLine[], servings: number): number | null => {
  if (servings <= 0) return null;
  let total = 0;
  let known = 0;
  for (const l of lines) {
    if (l.optional) continue;
    const g = gramsOf(l.quantity, l.unit, l.pieceGrams);
    if (l.proteinPer100g !== null && g !== null) { total += (g * l.proteinPer100g) / 100; known++; continue; }
    // a protein-rich line we cannot weigh makes the whole estimate untrustworthy
    if (["meat", "fish & seafood", "dairy & eggs"].includes(l.category) && l.proteinPer100g === null) return null;
    if (l.proteinPer100g !== null && g === null) return null;
  }
  return known === 0 ? null : Math.round(total / servings);
};
