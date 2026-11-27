CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE TYPE "public"."cuisine" AS ENUM('French', 'Italian', 'Spanish', 'Mediterranean', 'Middle Eastern', 'North African', 'Indian', 'Chinese', 'Japanese', 'Thai', 'Vietnamese', 'Korean', 'Mexican', 'American', 'British', 'Belgian', 'Other');--> statement-breakpoint
CREATE TYPE "public"."ingredient_category" AS ENUM('vegetables', 'fruit', 'herbs', 'bakery', 'meat', 'fish & seafood', 'dairy & eggs', 'pantry', 'spices', 'frozen', 'other');--> statement-breakpoint
CREATE TYPE "public"."meal_kind" AS ENUM('batch', 'fresh');--> statement-breakpoint
CREATE TYPE "public"."plan_status" AS ENUM('draft', 'shared');--> statement-breakpoint
CREATE TYPE "public"."recipe_type" AS ENUM('breakfast', 'lunch', 'dinner', 'dessert', 'snack', 'soup', 'side', 'salad', 'sauce', 'drink');--> statement-breakpoint
CREATE TYPE "public"."unit" AS ENUM('g', 'kg', 'ml', 'l', 'tsp', 'tbsp', 'piece', 'clove', 'bunch', 'pinch', 'can', 'pack');--> statement-breakpoint
CREATE TABLE "api_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"prefix" text NOT NULL,
	"token_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "api_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "customisation_ingredients" (
	"recipe_id" uuid NOT NULL,
	"family_id" uuid NOT NULL,
	"ingredient_id" uuid NOT NULL,
	"quantity" numeric,
	"unit" "unit",
	"removed" boolean DEFAULT false NOT NULL,
	CONSTRAINT "customisation_ingredients_recipe_id_family_id_ingredient_id_pk" PRIMARY KEY("recipe_id","family_id","ingredient_id")
);
--> statement-breakpoint
CREATE TABLE "families" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"country_code" text DEFAULT 'FR' NOT NULL,
	"week_start_day" integer DEFAULT 6 NOT NULL,
	"weekly_meal_target" integer,
	"invite_code" text,
	"invite_created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"guest_token" text,
	"batch_day" integer,
	"batch_start_minutes" integer DEFAULT 660 NOT NULL,
	"burners" integer DEFAULT 4 NOT NULL,
	"max_parallel" integer DEFAULT 3 NOT NULL,
	"kitchen_extras" text[] DEFAULT '{oven}' NOT NULL,
	"fish_on_the_day" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "families_invite_code_unique" UNIQUE("invite_code"),
	CONSTRAINT "families_guest_token_unique" UNIQUE("guest_token"),
	CONSTRAINT "families_kitchen_chk" CHECK ("families"."burners" between 1 and 8 and "families"."max_parallel" between 1 and 8 and "families"."batch_start_minutes" between 0 and 1439 and ("families"."batch_day" is null or "families"."batch_day" between 0 and 6)),
	CONSTRAINT "families_week_start_day_chk" CHECK ("families"."week_start_day" between 0 and 6)
);
--> statement-breakpoint
CREATE TABLE "family_excluded_ingredients" (
	"family_id" uuid NOT NULL,
	"ingredient_id" uuid NOT NULL,
	CONSTRAINT "family_excluded_ingredients_family_id_ingredient_id_pk" PRIMARY KEY("family_id","ingredient_id")
);
--> statement-breakpoint
CREATE TABLE "family_routine_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"label" text NOT NULL,
	"amount" text,
	"category" "ingredient_category" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "family_substitutes" (
	"family_id" uuid NOT NULL,
	"ingredient_id" uuid NOT NULL,
	"diet_tag" text NOT NULL,
	"substitute_id" uuid NOT NULL,
	CONSTRAINT "family_substitutes_family_id_ingredient_id_diet_tag_pk" PRIMARY KEY("family_id","ingredient_id","diet_tag")
);
--> statement-breakpoint
CREATE TABLE "favourites" (
	"user_id" text NOT NULL,
	"recipe_id" uuid NOT NULL,
	CONSTRAINT "favourites_user_id_recipe_id_pk" PRIMARY KEY("user_id","recipe_id")
);
--> statement-breakpoint
CREATE TABLE "household_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"name" text NOT NULL,
	"diet_tags" text[] DEFAULT '{}' NOT NULL,
	"user_id" text,
	"portion" numeric(3, 2) DEFAULT '1' NOT NULL,
	"protein_target" integer,
	"protein_other" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "household_members_chk" CHECK ("household_members"."portion" between 0.25 and 2 and ("household_members"."protein_target" is null or "household_members"."protein_target" between 0 and 400) and "household_members"."protein_other" between 0 and 400)
);
--> statement-breakpoint
CREATE TABLE "ingredient_substitutes" (
	"ingredient_id" uuid NOT NULL,
	"diet_tag" text NOT NULL,
	"substitute_id" uuid NOT NULL,
	CONSTRAINT "ingredient_substitutes_ingredient_id_diet_tag_pk" PRIMARY KEY("ingredient_id","diet_tag")
);
--> statement-breakpoint
CREATE TABLE "ingredients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"category" "ingredient_category" NOT NULL,
	"is_produce" boolean DEFAULT false NOT NULL,
	"contains" text[] DEFAULT '{}' NOT NULL,
	"protein_per_100g" numeric(5, 1),
	"piece_grams" integer,
	CONSTRAINT "ingredients_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "join_requests" (
	"user_id" text PRIMARY KEY NOT NULL,
	"family_id" uuid NOT NULL,
	"bring_history" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "meal_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"week_start" date NOT NULL,
	"status" "plan_status" DEFAULT 'draft' NOT NULL,
	"extra_people" integer DEFAULT 0 NOT NULL,
	"absent_member_ids" uuid[] DEFAULT '{}' NOT NULL,
	"created_by" text NOT NULL,
	CONSTRAINT "meal_plans_family_id_week_start_unique" UNIQUE("family_id","week_start"),
	CONSTRAINT "meal_plans_extra_people_chk" CHECK ("meal_plans"."extra_people" between 0 and 10)
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"type" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pantry_staples" (
	"family_id" uuid NOT NULL,
	"ingredient_id" uuid NOT NULL,
	CONSTRAINT "pantry_staples_family_id_ingredient_id_pk" PRIMARY KEY("family_id","ingredient_id")
);
--> statement-breakpoint
CREATE TABLE "plan_approvals" (
	"plan_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"approved_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plan_approvals_plan_id_user_id_pk" PRIMARY KEY("plan_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "plan_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plan_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_id" uuid NOT NULL,
	"recipe_id" uuid NOT NULL,
	"kind" "meal_kind" NOT NULL,
	"meals" integer DEFAULT 1 NOT NULL,
	"days" smallint[] DEFAULT '{}' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plan_entries_meals_chk" CHECK ("plan_entries"."meals" between 1 and 20)
);
--> statement-breakpoint
CREATE TABLE "produce_seasons" (
	"ingredient_id" uuid NOT NULL,
	"country_code" text NOT NULL,
	"months" integer[] NOT NULL,
	CONSTRAINT "produce_seasons_ingredient_id_country_code_pk" PRIMARY KEY("ingredient_id","country_code")
);
--> statement-breakpoint
CREATE TABLE "profiles" (
	"id" text PRIMARY KEY NOT NULL,
	"display_name" text NOT NULL,
	"family_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rate_events" (
	"key" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ratings" (
	"user_id" text NOT NULL,
	"plan_entry_id" uuid NOT NULL,
	"value" integer NOT NULL,
	CONSTRAINT "ratings_user_id_plan_entry_id_pk" PRIMARY KEY("user_id","plan_entry_id"),
	CONSTRAINT "ratings_value_chk" CHECK ("ratings"."value" in (-1, 1))
);
--> statement-breakpoint
CREATE TABLE "recipe_customisations" (
	"recipe_id" uuid NOT NULL,
	"family_id" uuid NOT NULL,
	"note" text,
	"updated_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recipe_customisations_recipe_id_family_id_pk" PRIMARY KEY("recipe_id","family_id")
);
--> statement-breakpoint
CREATE TABLE "recipe_ingredients" (
	"recipe_id" uuid NOT NULL,
	"ingredient_id" uuid NOT NULL,
	"quantity" numeric,
	"unit" "unit",
	"note" text,
	"optional" boolean DEFAULT false NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "recipe_ingredients_recipe_id_ingredient_id_pk" PRIMARY KEY("recipe_id","ingredient_id")
);
--> statement-breakpoint
CREATE TABLE "recipe_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recipe_id" uuid NOT NULL,
	"reporter_id" text NOT NULL,
	"reason" text NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	CONSTRAINT "recipe_reports_recipe_id_reporter_id_unique" UNIQUE("recipe_id","reporter_id")
);
--> statement-breakpoint
CREATE TABLE "recipes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_family_id" uuid,
	"variant_group_id" uuid,
	"title" text NOT NULL,
	"servings" integer NOT NULL,
	"prep_minutes" integer NOT NULL,
	"type" "recipe_type" NOT NULL,
	"cuisine" "cuisine" NOT NULL,
	"instructions" text[] DEFAULT '{}' NOT NULL,
	"freezer_friendly" boolean DEFAULT false NOT NULL,
	"batch_friendly" boolean DEFAULT false NOT NULL,
	"fridge_days" integer,
	"image_url" text,
	"source_url" text,
	"credit" text,
	"archived_at" timestamp with time zone,
	"hidden_at" timestamp with time zone,
	"cook_with" text[] DEFAULT '{}' NOT NULL,
	"hands_on_minutes" integer,
	"private" boolean DEFAULT false NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recipes_servings_chk" CHECK ("recipes"."servings" between 1 and 100)
);
--> statement-breakpoint
CREATE TABLE "shopping_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_id" uuid NOT NULL,
	"ingredient_id" uuid,
	"unit" "unit",
	"label" text,
	"category" "ingredient_category",
	"checked" boolean DEFAULT false NOT NULL,
	"is_manual" boolean DEFAULT false NOT NULL,
	"routine_item_id" uuid
);
--> statement-breakpoint
ALTER TABLE "customisation_ingredients" ADD CONSTRAINT "customisation_ingredients_ingredient_id_ingredients_id_fk" FOREIGN KEY ("ingredient_id") REFERENCES "public"."ingredients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customisation_ingredients" ADD CONSTRAINT "customisation_ingredients_recipe_id_family_id_recipe_customisations_recipe_id_family_id_fk" FOREIGN KEY ("recipe_id","family_id") REFERENCES "public"."recipe_customisations"("recipe_id","family_id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "family_excluded_ingredients" ADD CONSTRAINT "family_excluded_ingredients_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_excluded_ingredients" ADD CONSTRAINT "family_excluded_ingredients_ingredient_id_ingredients_id_fk" FOREIGN KEY ("ingredient_id") REFERENCES "public"."ingredients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_routine_items" ADD CONSTRAINT "family_routine_items_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_substitutes" ADD CONSTRAINT "family_substitutes_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_substitutes" ADD CONSTRAINT "family_substitutes_ingredient_id_ingredients_id_fk" FOREIGN KEY ("ingredient_id") REFERENCES "public"."ingredients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_substitutes" ADD CONSTRAINT "family_substitutes_substitute_id_ingredients_id_fk" FOREIGN KEY ("substitute_id") REFERENCES "public"."ingredients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "favourites" ADD CONSTRAINT "favourites_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "household_members" ADD CONSTRAINT "household_members_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ingredient_substitutes" ADD CONSTRAINT "ingredient_substitutes_ingredient_id_ingredients_id_fk" FOREIGN KEY ("ingredient_id") REFERENCES "public"."ingredients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ingredient_substitutes" ADD CONSTRAINT "ingredient_substitutes_substitute_id_ingredients_id_fk" FOREIGN KEY ("substitute_id") REFERENCES "public"."ingredients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "join_requests" ADD CONSTRAINT "join_requests_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meal_plans" ADD CONSTRAINT "meal_plans_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pantry_staples" ADD CONSTRAINT "pantry_staples_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pantry_staples" ADD CONSTRAINT "pantry_staples_ingredient_id_ingredients_id_fk" FOREIGN KEY ("ingredient_id") REFERENCES "public"."ingredients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_approvals" ADD CONSTRAINT "plan_approvals_plan_id_meal_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."meal_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_comments" ADD CONSTRAINT "plan_comments_plan_id_meal_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."meal_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_entries" ADD CONSTRAINT "plan_entries_plan_id_meal_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."meal_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_entries" ADD CONSTRAINT "plan_entries_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "produce_seasons" ADD CONSTRAINT "produce_seasons_ingredient_id_ingredients_id_fk" FOREIGN KEY ("ingredient_id") REFERENCES "public"."ingredients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_plan_entry_id_plan_entries_id_fk" FOREIGN KEY ("plan_entry_id") REFERENCES "public"."plan_entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_customisations" ADD CONSTRAINT "recipe_customisations_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_customisations" ADD CONSTRAINT "recipe_customisations_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_ingredients" ADD CONSTRAINT "recipe_ingredients_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_ingredients" ADD CONSTRAINT "recipe_ingredients_ingredient_id_ingredients_id_fk" FOREIGN KEY ("ingredient_id") REFERENCES "public"."ingredients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_reports" ADD CONSTRAINT "recipe_reports_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_owner_family_id_families_id_fk" FOREIGN KEY ("owner_family_id") REFERENCES "public"."families"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shopping_items" ADD CONSTRAINT "shopping_items_plan_id_meal_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."meal_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shopping_items" ADD CONSTRAINT "shopping_items_ingredient_id_ingredients_id_fk" FOREIGN KEY ("ingredient_id") REFERENCES "public"."ingredients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shopping_items" ADD CONSTRAINT "shopping_items_routine_item_id_family_routine_items_id_fk" FOREIGN KEY ("routine_item_id") REFERENCES "public"."family_routine_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "api_tokens_user_idx" ON "api_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "customisation_ingredients_family_idx" ON "customisation_ingredients" USING btree ("family_id","recipe_id");--> statement-breakpoint
CREATE INDEX "customisation_ingredients_ingredient_idx" ON "customisation_ingredients" USING btree ("ingredient_id");--> statement-breakpoint
CREATE INDEX "families_guest_created_idx" ON "families" USING btree ("created_at") WHERE "families"."guest_token" is not null;--> statement-breakpoint
CREATE INDEX "family_routine_items_family_idx" ON "family_routine_items" USING btree ("family_id");--> statement-breakpoint
CREATE INDEX "favourites_recipe_idx" ON "favourites" USING btree ("recipe_id");--> statement-breakpoint
CREATE INDEX "household_members_family_idx" ON "household_members" USING btree ("family_id");--> statement-breakpoint
CREATE INDEX "ingredients_name_trgm_idx" ON "ingredients" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "join_requests_family_idx" ON "join_requests" USING btree ("family_id");--> statement-breakpoint
CREATE INDEX "notifications_user_idx" ON "notifications" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "plan_comments_plan_idx" ON "plan_comments" USING btree ("plan_id","created_at");--> statement-breakpoint
CREATE INDEX "plan_entries_plan_idx" ON "plan_entries" USING btree ("plan_id");--> statement-breakpoint
CREATE INDEX "plan_entries_recipe_idx" ON "plan_entries" USING btree ("recipe_id");--> statement-breakpoint
CREATE INDEX "produce_seasons_country_idx" ON "produce_seasons" USING btree ("country_code");--> statement-breakpoint
CREATE INDEX "profiles_family_idx" ON "profiles" USING btree ("family_id");--> statement-breakpoint
CREATE INDEX "rate_events_key_at" ON "rate_events" USING btree ("key","at");--> statement-breakpoint
CREATE INDEX "ratings_entry_idx" ON "ratings" USING btree ("plan_entry_id");--> statement-breakpoint
CREATE INDEX "recipe_customisations_family_idx" ON "recipe_customisations" USING btree ("family_id");--> statement-breakpoint
CREATE INDEX "recipe_ingredients_ingredient_idx" ON "recipe_ingredients" USING btree ("ingredient_id");--> statement-breakpoint
CREATE INDEX "recipe_reports_open_idx" ON "recipe_reports" USING btree ("recipe_id") WHERE "recipe_reports"."resolved_at" is null;--> statement-breakpoint
CREATE INDEX "recipes_owner_family_idx" ON "recipes" USING btree ("owner_family_id");--> statement-breakpoint
CREATE INDEX "recipes_created_by_idx" ON "recipes" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "recipes_variant_group_idx" ON "recipes" USING btree ("variant_group_id") WHERE "recipes"."variant_group_id" is not null;--> statement-breakpoint
CREATE INDEX "recipes_title_trgm_idx" ON "recipes" USING gin ("title" gin_trgm_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "shopping_items_routine_uq" ON "shopping_items" USING btree ("plan_id","routine_item_id") WHERE "shopping_items"."routine_item_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "shopping_items_line_unit_uq" ON "shopping_items" USING btree ("plan_id","ingredient_id","unit") WHERE "shopping_items"."is_manual" = false and "shopping_items"."unit" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "shopping_items_line_nounit_uq" ON "shopping_items" USING btree ("plan_id","ingredient_id") WHERE "shopping_items"."is_manual" = false and "shopping_items"."unit" is null;--> statement-breakpoint
CREATE INDEX "shopping_items_plan_idx" ON "shopping_items" USING btree ("plan_id");