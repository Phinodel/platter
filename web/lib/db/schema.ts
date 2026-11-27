import { sql } from "drizzle-orm";
import {
  boolean, check, date, foreignKey, index, integer, jsonb, numeric, smallint, pgEnum, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid, unique,
} from "drizzle-orm/pg-core";
import * as L from "@/lib/domain/lists";

const enumOf = <T extends readonly [string, ...string[]]>(name: string, values: T) => pgEnum(name, values);

export const recipeTypeEnum = enumOf("recipe_type", L.RECIPE_TYPES);
export const cuisineEnum = enumOf("cuisine", L.CUISINES);
export const unitEnum = enumOf("unit", L.UNITS);
export const ingredientCategoryEnum = enumOf("ingredient_category", L.INGREDIENT_CATEGORIES);
export const mealKindEnum = enumOf("meal_kind", L.MEAL_KINDS);
export const planStatusEnum = enumOf("plan_status", L.PLAN_STATUSES);

const id = () => uuid("id").primaryKey().default(sql`gen_random_uuid()`);
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const families = pgTable("families", {
  id: id(),
  name: text("name").notNull(),
  countryCode: text("country_code").notNull().default("FR"),
  weekStartDay: integer("week_start_day").notNull().default(6),
  weeklyMealTarget: integer("weekly_meal_target"),
  inviteCode: text("invite_code").unique(),
  inviteCreatedAt: timestamp("invite_created_at", { withTimezone: true }).notNull().defaultNow(),
  guestToken: text("guest_token").unique(),
  // The kitchen: which day the big batch session happens (null = the first day of the plan week), when it starts,
  // how many things can be cooked at once and what kit there is.
  batchDay: integer("batch_day"),
  batchStartMinutes: integer("batch_start_minutes").notNull().default(660),
  burners: integer("burners").notNull().default(4),
  maxParallel: integer("max_parallel").notNull().default(3),
  kitchenExtras: text("kitchen_extras").array().notNull().default(sql`'{oven}'`),
  // Fish and shellfish are cooked and eaten on the day, never batch-cooked. On by default, a family can switch it off.
  fishOnTheDay: boolean("fish_on_the_day").notNull().default(true),
  createdAt: createdAt(),
}, (t) => [
  check("families_kitchen_chk", sql`${t.burners} between 1 and 8 and ${t.maxParallel} between 1 and 8 and ${t.batchStartMinutes} between 0 and 1439 and (${t.batchDay} is null or ${t.batchDay} between 0 and 6)`),
  check("families_week_start_day_chk", sql`${t.weekStartDay} between 0 and 6`),
  index("families_guest_created_idx").on(t.createdAt).where(sql`${t.guestToken} is not null`),
]);

export const profiles = pgTable("profiles", {
  id: text("id").primaryKey(),
  displayName: text("display_name").notNull(),
  familyId: uuid("family_id").notNull().references(() => families.id),
}, (t) => [
  index("profiles_family_idx").on(t.familyId),
]);

export const householdMembers = pgTable("household_members", {
  id: id(),
  familyId: uuid("family_id").notNull().references(() => families.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  dietTags: text("diet_tags").array().notNull().default(sql`'{}'`),
  userId: text("user_id"),
  portion: numeric("portion", { precision: 3, scale: 2 }).notNull().default("1"), // 1 = an adult portion, 0.5 = a child
  proteinTarget: integer("protein_target"), // grams a day, optional
  proteinOther: integer("protein_other").notNull().default(0), // grams a day from breakfast and shakes
}, (t) => [
  check("household_members_chk", sql`${t.portion} between 0.25 and 2 and (${t.proteinTarget} is null or ${t.proteinTarget} between 0 and 400) and ${t.proteinOther} between 0 and 400`),
  index("household_members_family_idx").on(t.familyId),
]);

export const ingredients = pgTable("ingredients", {
  id: id(),
  name: text("name").notNull().unique(),
  category: ingredientCategoryEnum("category").notNull(),
  isProduce: boolean("is_produce").notNull().default(false),
  contains: text("contains").array().notNull().default(sql`'{}'`),
  proteinPer100g: numeric("protein_per_100g", { precision: 5, scale: 1 }),
  pieceGrams: integer("piece_grams"), // typical weight of one piece, for protein estimates
}, (t) => [
  index("ingredients_name_trgm_idx").using("gin", sql`${t.name} gin_trgm_ops`),
]);

export const produceSeasons = pgTable("produce_seasons", {
  ingredientId: uuid("ingredient_id").notNull().references(() => ingredients.id, { onDelete: "cascade" }),
  countryCode: text("country_code").notNull(),
  months: integer("months").array().notNull(),
}, (t) => [primaryKey({ columns: [t.ingredientId, t.countryCode] }),
  index("produce_seasons_country_idx").on(t.countryCode),
]);

export const recipes = pgTable("recipes", {
  id: id(),
  ownerFamilyId: uuid("owner_family_id").references(() => families.id, { onDelete: "set null" }),
  variantGroupId: uuid("variant_group_id"),
  title: text("title").notNull(),
  // The readable address (/recipes/leek-soup). Null for saved links, which keep their id so a private title never shows up in a URL.
  slug: text("slug").unique(),
  servings: integer("servings").notNull(),
  prepMinutes: integer("prep_minutes").notNull(),
  type: recipeTypeEnum("type").notNull(),
  cuisine: cuisineEnum("cuisine").notNull(),
  instructions: text("instructions").array().notNull().default(sql`'{}'`),
  freezerFriendly: boolean("freezer_friendly").notNull().default(false),
  batchFriendly: boolean("batch_friendly").notNull().default(false),
  fridgeDays: integer("fridge_days"),
  imageUrl: text("image_url"),
  sourceUrl: text("source_url"),
  credit: text("credit"),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  hiddenAt: timestamp("hidden_at", { withTimezone: true }),
  cookWith: text("cook_with").array().notNull().default(sql`'{}'`),
  handsOnMinutes: integer("hands_on_minutes"),
  // A private recipe (a saved video or post link) is only ever visible to its owner family.
  private: boolean("private").notNull().default(false),
  createdBy: text("created_by").notNull(),
  createdAt: createdAt(),
}, (t) => [
  index("recipes_owner_family_idx").on(t.ownerFamilyId),
  index("recipes_created_by_idx").on(t.createdBy),
  index("recipes_variant_group_idx").on(t.variantGroupId).where(sql`${t.variantGroupId} is not null`),
  index("recipes_title_trgm_idx").using("gin", sql`${t.title} gin_trgm_ops`),
  check("recipes_servings_chk", sql`${t.servings} between 1 and 100`),
]);

// Addresses a recipe used to have, so shared links keep working after a rename.
export const recipeSlugHistory = pgTable("recipe_slug_history", {
  slug: text("slug").primaryKey(),
  recipeId: uuid("recipe_id").notNull().references(() => recipes.id, { onDelete: "cascade" }),
}, (t) => [index("recipe_slug_history_recipe_idx").on(t.recipeId)]);

export const recipeIngredients = pgTable("recipe_ingredients", {
  recipeId: uuid("recipe_id").notNull().references(() => recipes.id, { onDelete: "cascade" }),
  ingredientId: uuid("ingredient_id").notNull().references(() => ingredients.id),
  quantity: numeric("quantity"),
  unit: unitEnum("unit"),
  note: text("note"),
  optional: boolean("optional").notNull().default(false), // served on the side: never on the shopping list
  position: integer("position").notNull().default(0),
}, (t) => [primaryKey({ columns: [t.recipeId, t.ingredientId] }),
  index("recipe_ingredients_ingredient_idx").on(t.ingredientId),
]);

export const recipeCustomisations = pgTable("recipe_customisations", {
  recipeId: uuid("recipe_id").notNull().references(() => recipes.id, { onDelete: "cascade" }),
  familyId: uuid("family_id").notNull().references(() => families.id, { onDelete: "cascade" }),
  note: text("note"),
  updatedBy: text("updated_by").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.recipeId, t.familyId] }),
  index("recipe_customisations_family_idx").on(t.familyId),
]);

export const customisationIngredients = pgTable("customisation_ingredients", {
  recipeId: uuid("recipe_id").notNull(),
  familyId: uuid("family_id").notNull(),
  ingredientId: uuid("ingredient_id").notNull().references(() => ingredients.id),
  quantity: numeric("quantity"),
  unit: unitEnum("unit"),
  removed: boolean("removed").notNull().default(false),
}, (t) => [
  primaryKey({ columns: [t.recipeId, t.familyId, t.ingredientId] }),
  foreignKey({ columns: [t.recipeId, t.familyId], foreignColumns: [recipeCustomisations.recipeId, recipeCustomisations.familyId] }).onDelete("cascade").onUpdate("cascade"),
  index("customisation_ingredients_family_idx").on(t.familyId, t.recipeId),
  index("customisation_ingredients_ingredient_idx").on(t.ingredientId),
]);

export const favourites = pgTable("favourites", {
  userId: text("user_id").notNull(),
  recipeId: uuid("recipe_id").notNull().references(() => recipes.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.userId, t.recipeId] }),
  index("favourites_recipe_idx").on(t.recipeId),
]);

export const mealPlans = pgTable("meal_plans", {
  id: id(),
  familyId: uuid("family_id").notNull().references(() => families.id, { onDelete: "cascade" }),
  weekStart: date("week_start", { mode: "string" }).notNull(),
  status: planStatusEnum("status").notNull().default("draft"),
  extraPeople: integer("extra_people").notNull().default(0),
  absentMemberIds: uuid("absent_member_ids").array().notNull().default(sql`'{}'`),
  createdBy: text("created_by").notNull(),
}, (t) => [unique().on(t.familyId, t.weekStart),
  check("meal_plans_extra_people_chk", sql`${t.extraPeople} between 0 and 10`),
]);

export const planEntries = pgTable("plan_entries", {
  id: id(),
  planId: uuid("plan_id").notNull().references(() => mealPlans.id, { onDelete: "cascade" }),
  recipeId: uuid("recipe_id").notNull().references(() => recipes.id),
  kind: mealKindEnum("kind").notNull(),
  meals: integer("meals").notNull().default(1),
  days: smallint("days").array().notNull().default(sql`'{}'`), // evenings (0 = first day of the week) this dish is eaten
  createdAt: createdAt(),
}, (t) => [
  index("plan_entries_plan_idx").on(t.planId),
  index("plan_entries_recipe_idx").on(t.recipeId),
  check("plan_entries_meals_chk", sql`${t.meals} between 1 and 20`),
]);

export const familyExcluded = pgTable("family_excluded_ingredients", {
  familyId: uuid("family_id").notNull().references(() => families.id, { onDelete: "cascade" }),
  ingredientId: uuid("ingredient_id").notNull().references(() => ingredients.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.familyId, t.ingredientId] })]);

export const familyRoutineItems = pgTable("family_routine_items", {
  id: id(),
  familyId: uuid("family_id").notNull().references(() => families.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  amount: text("amount"),
  category: ingredientCategoryEnum("category").notNull(),
  createdAt: createdAt(),
}, (t) => [index("family_routine_items_family_idx").on(t.familyId)]);

export const shoppingItems = pgTable("shopping_items", {
  id: id(),
  planId: uuid("plan_id").notNull().references(() => mealPlans.id, { onDelete: "cascade" }),
  ingredientId: uuid("ingredient_id").references(() => ingredients.id),
  unit: unitEnum("unit"),
  label: text("label"),
  category: ingredientCategoryEnum("category"),
  checked: boolean("checked").notNull().default(false),
  isManual: boolean("is_manual").notNull().default(false),
  routineItemId: uuid("routine_item_id").references(() => familyRoutineItems.id, { onDelete: "cascade" }),
}, (t) => [
  uniqueIndex("shopping_items_routine_uq").on(t.planId, t.routineItemId).where(sql`${t.routineItemId} is not null`),
  uniqueIndex("shopping_items_line_unit_uq").on(t.planId, t.ingredientId, t.unit).where(sql`${t.isManual} = false and ${t.unit} is not null`),
  uniqueIndex("shopping_items_line_nounit_uq").on(t.planId, t.ingredientId).where(sql`${t.isManual} = false and ${t.unit} is null`),
  index("shopping_items_plan_idx").on(t.planId),
]);

export const ingredientSubstitutes = pgTable("ingredient_substitutes", {
  ingredientId: uuid("ingredient_id").notNull().references(() => ingredients.id, { onDelete: "cascade" }),
  dietTag: text("diet_tag").notNull(),
  substituteId: uuid("substitute_id").notNull().references(() => ingredients.id),
}, (t) => [primaryKey({ columns: [t.ingredientId, t.dietTag] })]);

export const familySubstitutes = pgTable("family_substitutes", {
  familyId: uuid("family_id").notNull().references(() => families.id, { onDelete: "cascade" }),
  ingredientId: uuid("ingredient_id").notNull().references(() => ingredients.id, { onDelete: "cascade" }),
  dietTag: text("diet_tag").notNull(),
  substituteId: uuid("substitute_id").notNull().references(() => ingredients.id),
}, (t) => [primaryKey({ columns: [t.familyId, t.ingredientId, t.dietTag] })]);

export const planApprovals = pgTable("plan_approvals", {
  planId: uuid("plan_id").notNull().references(() => mealPlans.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  approvedAt: timestamp("approved_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.planId, t.userId] })]);

export const planComments = pgTable("plan_comments", {
  id: id(),
  planId: uuid("plan_id").notNull().references(() => mealPlans.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  body: text("body").notNull(),
  createdAt: createdAt(),
}, (t) => [
  index("plan_comments_plan_idx").on(t.planId, t.createdAt),
]);

// A link to a person's shared recipes (and their family's "Our versions"), good for 7 days. One per person: a new link replaces the old.
// Only the hash of the token is stored.
export const recipeShares = pgTable("recipe_shares", {
  id: id(),
  tokenHash: text("token_hash").notNull().unique(),
  userId: text("user_id").notNull().unique(),
  familyId: uuid("family_id").notNull().references(() => families.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

export const notifications = pgTable("notifications", {
  id: id(),
  userId: text("user_id").notNull(),
  type: text("type").notNull(),
  payload: jsonb("payload").notNull().default(sql`'{}'::jsonb`),
  readAt: timestamp("read_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [
  index("notifications_user_idx").on(t.userId, t.createdAt),
]);

export const ratings = pgTable("ratings", {
  userId: text("user_id").notNull(),
  planEntryId: uuid("plan_entry_id").notNull().references(() => planEntries.id, { onDelete: "cascade" }),
  value: integer("value").notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.planEntryId] }),
  index("ratings_entry_idx").on(t.planEntryId),
  check("ratings_value_chk", sql`${t.value} in (-1, 1)`),
]);

export const pantryStaples = pgTable("pantry_staples", {
  familyId: uuid("family_id").notNull().references(() => families.id, { onDelete: "cascade" }),
  ingredientId: uuid("ingredient_id").notNull().references(() => ingredients.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.familyId, t.ingredientId] })]);

export const apiTokens = pgTable("api_tokens", {
  id: id(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  prefix: text("prefix").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  createdAt: createdAt(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
}, (t) => [
  index("api_tokens_user_idx").on(t.userId),
]);

export const rateEvents = pgTable("rate_events", {
  key: text("key").notNull(),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("rate_events_key_at").on(t.key, t.at)]);

export const recipeReports = pgTable("recipe_reports", {
  id: id(),
  recipeId: uuid("recipe_id").notNull().references(() => recipes.id, { onDelete: "cascade" }),
  reporterId: text("reporter_id").notNull(),
  reason: text("reason").notNull(),
  note: text("note"),
  createdAt: createdAt(),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
}, (t) => [
  unique().on(t.recipeId, t.reporterId),
  index("recipe_reports_open_idx").on(t.recipeId).where(sql`${t.resolvedAt} is null`),
]);

// Someone who entered a family's invite code and waits for a member to accept them. One pending request per person.
export const joinRequests = pgTable("join_requests", {
  userId: text("user_id").primaryKey(),
  familyId: uuid("family_id").notNull().references(() => families.id, { onDelete: "cascade" }),
  bringHistory: boolean("bring_history").notNull().default(false),
  createdAt: createdAt(),
}, (t) => [index("join_requests_family_idx").on(t.familyId)]);
