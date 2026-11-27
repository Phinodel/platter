export const RECIPE_TYPES = ["breakfast", "lunch", "dinner", "dessert", "snack", "soup", "side", "salad", "sauce", "drink"] as const;
export const CUISINES = ["French", "Italian", "Spanish", "Mediterranean", "Middle Eastern", "North African", "Indian", "Chinese", "Japanese", "Thai", "Vietnamese", "Korean", "Mexican", "American", "British", "Belgian", "Other"] as const;
// Dropdowns show these (A to Z, "Other" last). The unsorted lists above stay as they are because the database enums follow their order.
export const RECIPE_TYPES_SORTED = [...RECIPE_TYPES].sort();
export const CUISINES_SORTED = [...CUISINES].sort((a, b) => (a === "Other" ? 1 : b === "Other" ? -1 : a.localeCompare(b)));
export const UNITS = ["g", "kg", "ml", "l", "tsp", "tbsp", "piece", "clove", "bunch", "pinch", "can", "pack"] as const;
export const INGREDIENT_CATEGORIES = ["vegetables", "fruit", "herbs", "bakery", "meat", "fish & seafood", "dairy & eggs", "pantry", "spices", "frozen", "other"] as const;
export const DIET_TAGS = ["vegetarian", "vegan", "gluten-free", "lactose-free", "nut allergy", "egg allergy", "shellfish allergy"] as const;
// Short labels for the small chips (the full name stays in the tooltip and for screen readers).
export const DIET_SHORT: Record<(typeof DIET_TAGS)[number], string> = { vegetarian: "V", vegan: "VG", "gluten-free": "GF", "lactose-free": "LF", "nut allergy": "NF", "egg allergy": "EF", "shellfish allergy": "SF" };
export const dietShort = (tag: string | undefined): string => (tag && (DIET_SHORT as Record<string, string>)[tag]) || "Diet";
export const CONTAINS_FLAGS = ["gluten", "meat", "fish", "shellfish", "dairy", "egg", "nuts"] as const;
// How a dish gets cooked (a recipe can use several) and what extra kit a kitchen may have. The hob is always there.
export const COOK_METHODS = ["hob", "oven", "cookeo", "slow cooker", "pressure cooker", "air fryer", "no cooking"] as const;
export const KITCHEN_EXTRAS = ["oven", "cookeo", "slow cooker", "pressure cooker", "air fryer"] as const;
export const MEAL_KINDS = ["batch", "fresh"] as const;
export const REPORT_REASONS = ["spam", "offensive", "copyright", "wrong", "other"] as const;
export const REPORT_HIDE_AT = 3; // distinct open reports that hide a recipe until someone looks at it
export const PLAN_STATUSES = ["draft", "shared"] as const;

export type Cuisine = (typeof CUISINES)[number];
export type Unit = (typeof UNITS)[number];
export type IngredientCategory = (typeof INGREDIENT_CATEGORIES)[number];
export type DietTag = (typeof DIET_TAGS)[number];
export type ContainsFlag = (typeof CONTAINS_FLAGS)[number];

export const DIET_EXCLUDES: Record<DietTag, readonly ContainsFlag[]> = {
  vegetarian: ["meat", "fish", "shellfish"],
  vegan: ["meat", "fish", "shellfish", "dairy", "egg"],
  "gluten-free": ["gluten"],
  "lactose-free": ["dairy"],
  "nut allergy": ["nuts"],
  "egg allergy": ["egg"],
  "shellfish allergy": ["shellfish"],
};
