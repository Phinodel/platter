import type { ContainsFlag } from "@/lib/domain/lists";

// Best-effort allergen guess from an ingredient name. Only ever adds flags; a human can still be more precise.
type Rule = { flag: ContainsFlag; has: RegExp; not?: RegExp };

const RULES: Rule[] = [
  {
    flag: "gluten",
    has: /\b(wheat|flour|pasta|spaghetti|penne|fusilli|farfalle|tagliatelle|linguine|orzo|lasagne|macaroni|udon|noodles?|couscous|bulgur|semolina|barley|rye|bread|breadcrumbs?|panko|pastry|filo|tortilla|pitta|naan|chapati|biscuits?|crackers?|oats?|rolled oats|stock cubes?|bouillon|soy sauce|seitan|cake|sponge|crumpet|bun|croissant|dough|pizza base|worcestershire)\b/,
    not: /gluten[- ]free|rice noodles?|rice flour|corn ?flour|cornstarch|buckwheat|coconut flour|gram flour|chickpea flour|almond flour|potato flour|tamari|rice paper|oat milk|flat rice/,
  },
  { flag: "egg", has: /\b(eggs?|egg whites?|yolks?|mayonnaise|mayo|meringue|aioli|hollandaise|custard)\b/, not: /egg[- ]free|vegan/ },
  {
    flag: "dairy",
    has: /\b(milk|butter|cream|cheese|cheddar|parmesan|mozzarella|feta|halloumi|ricotta|mascarpone|yogh?urt|ghee|cr[eè]me fra[iî]che|custard|buttermilk|whey|paneer|brie|camembert|gruy[eè]re|emmental|stilton|skyr|kefir|lactose)\b/,
    not: /coconut (milk|cream)|creamed coconut|oat milk|almond milk|soy(a)? milk|rice milk|plant|vegan|peanut butter|nut butter|cocoa butter|butter beans?|dairy[- ]free|lactose[- ]free|cream of tartar|shea/,
  },
  { flag: "nuts", has: /\b(almonds?|walnuts?|cashews?|hazelnuts?|pistachios?|pecans?|macadamias?|brazil nuts?|pine nuts?|peanuts?|praline|marzipan|nutella)\b/, not: /nut[- ]free/ },
  {
    flag: "meat",
    has: /\b(chicken|beef|pork|lamb|bacon|sausages?|chorizo|ham|turkey|duck|veal|mince|steak|gammon|prosciutto|pancetta|salami|pepperoni|lard|suet|venison|rabbit|goose|meatballs?|brisket|oxtail|liver|gelatine)\b/,
    not: /vegetable|vegetarian|veggie|vegan|quorn|meat[- ]free|plant|soy|soya|mushroom|coconut/,
  },
  {
    flag: "fish",
    has: /\b(fish|salmon|cod|haddock|tuna|anchov(y|ies)|sardines?|mackerel|trout|sea bass|halibut|plaice|pollock|hake|monkfish|tilapia|herring|kippers?|caviar|roe|swordfish|snapper|worcestershire)\b/,
    not: /fish[- ]free|vegan|plant|fish fingers? free/,
  },
  { flag: "shellfish", has: /\b(prawns?|shrimps?|crab|lobster|langoustines?|mussels?|clams?|oysters?|scallops?|squid|calamari|octopus|crayfish|cockles?|whelks?|seafood)\b/, not: /vegan|plant|mushrooms?/ },
];

export const inferContains = (name: string, existing: readonly string[] = []): ContainsFlag[] => {
  const n = name.toLowerCase();
  const found = RULES.filter((r) => r.has.test(n) && !(r.not?.test(n))).map((r) => r.flag);
  return [...new Set([...existing, ...found])] as ContainsFlag[];
};

// A dish with fish or shellfish is cooked on the day. Sauces, stocks and pastes (worcestershire, fish sauce) still carry the
// allergen flag, but a pinch of them does not make a beef lasagne a fish dish.
export const FISH_CONDIMENTS = "sauce|stock|paste|ketchup|cube|powder|bouillon"; // plain alternation, so Postgres `~*` reads it too
export const isFreshFish = (l: { name: string; contains: readonly string[] }): boolean =>
  (l.contains.includes("fish") || l.contains.includes("shellfish")) && !new RegExp(FISH_CONDIMENTS).test(l.name.toLowerCase());
