// Sizes that keep a plan, a shopping list and the shared ingredient list useful (and cheap to cache).
export const PLAN_WARN_MEALS = 20; // gentle "this is a lot of work" note
export const PLAN_MAX_MEALS = 30; // no more dishes after this (28 = four meals a day for a week)
export const SHOPPING_MAX_ITEMS = 300;
export const MAX_NEW_INGREDIENTS_PER_SAVE = 25;
export const MAX_NEW_INGREDIENTS_PER_HOUR = 60;

export const PLAN_WARNING = "This looks like a lot of work! Consider more batch cooking options or bigger portions for leftovers.";
export const PLAN_FULL = `This plan already holds ${PLAN_MAX_MEALS} meals. That’s plenty: take a dish out before adding another.`;
export const SHOPPING_FULL = `The list is full (${SHOPPING_MAX_ITEMS} items). Tick off or remove a few before adding more.`;

export const planState = (meals: number): "ok" | "warn" | "full" => (meals >= PLAN_MAX_MEALS ? "full" : meals >= PLAN_WARN_MEALS ? "warn" : "ok");
