import { z } from "zod";
import { CONTAINS_FLAGS, INGREDIENT_CATEGORIES, UNITS } from "@/lib/domain/lists";
import { ingredientRowSchema, recipeDraftSchema } from "@/lib/domain/recipe-draft";

export const apiIngredientSchema = ingredientRowSchema.extend({
  quantity: z.number().min(0).max(100000).nullable().default(null),
  unit: z.enum(UNITS).nullable().default(null),
  note: z.string().trim().max(200).nullable().default(null),
  category: z.enum(INGREDIENT_CATEGORIES).default("other"),
  contains: z.array(z.enum(CONTAINS_FLAGS)).max(7).default([]),
  optional: z.boolean().default(false),
}).strict();

const methodStep = z.string().trim().min(15, "Write each step as a full sentence a home cook can follow").max(2000);

export const apiRecipeSchema = recipeDraftSchema.extend({
  instructions: z.array(methodStep).min(3, "Write a proper method: at least 3 clear steps").max(100),
  freezerFriendly: z.boolean().default(false),
  batchFriendly: z.boolean().default(false),
  fridgeDays: z.number().int().min(0).max(60).nullable().default(null),
  sourceUrl: recipeDraftSchema.shape.sourceUrl.optional().transform((v) => v ?? null),
  ingredients: z.array(apiIngredientSchema).min(1).max(150),
  onDuplicate: z.enum(["ask", "variant", "skip"]).default("ask"),
}).strict();

