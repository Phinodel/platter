import { z } from "zod";
import { CONTAINS_FLAGS, COOK_METHODS, CUISINES, INGREDIENT_CATEGORIES, RECIPE_TYPES, UNITS } from "@/lib/domain/lists";

const optionalUrl = z.string().trim().max(2000)
  .refine((s) => s === "" || /^https?:\/\//.test(s), "Must be an http(s) link")
  .transform((s) => s || null);

export const ingredientRowSchema = z.object({
  name: z.string().trim().min(1).max(120),
  quantity: z.number().min(0).max(100000).nullable(),
  unit: z.enum(UNITS).nullable(),
  note: z.string().trim().max(200).nullable(),
  category: z.enum(INGREDIENT_CATEGORIES),
  contains: z.array(z.enum(CONTAINS_FLAGS)).max(7).default([]),
  optional: z.boolean().default(false), // served on the side: kept off the shopping list
});

export const recipeDraftSchema = z.object({
  title: z.string().trim().min(1).max(200),
  servings: z.number().int().min(1).max(100),
  prepMinutes: z.number().int().min(0).max(1440),
  type: z.enum(RECIPE_TYPES),
  cuisine: z.enum(CUISINES),
  freezerFriendly: z.boolean(),
  batchFriendly: z.boolean(),
  fridgeDays: z.number().int().min(0).max(60).nullable(),
  sourceUrl: optionalUrl,
  instructions: z.array(z.string().trim().min(1).max(2000)).max(100),
  ingredients: z.array(ingredientRowSchema).min(1).max(150),
  shareFullName: z.boolean().default(false),
  cookWith: z.array(z.enum(COOK_METHODS)).max(7).default([]),
  handsOnMinutes: z.number().int().min(0).max(1440).nullable().default(null),
});

export type RecipeDraft = z.infer<typeof recipeDraftSchema>;
export type IngredientRow = z.infer<typeof ingredientRowSchema>;

export const parseDraft = (json: string): RecipeDraft => recipeDraftSchema.parse(JSON.parse(json));
