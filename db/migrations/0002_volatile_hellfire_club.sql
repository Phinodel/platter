CREATE TABLE "recipe_slug_history" (
	"slug" text PRIMARY KEY NOT NULL,
	"recipe_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "recipes" ADD COLUMN "slug" text;--> statement-breakpoint
ALTER TABLE "recipe_slug_history" ADD CONSTRAINT "recipe_slug_history_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "recipe_slug_history_recipe_idx" ON "recipe_slug_history" USING btree ("recipe_id");--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_slug_unique" UNIQUE("slug");