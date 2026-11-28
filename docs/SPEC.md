# Platter: product spec

What the app does.

## Goal

We batch-cook on the weekend and keep a few quick meals for weekdays. Deciding what to eat each week wears people out, so Platter should make it a five-minute job: show the good picks first (favourites, recommended, in season), build the plan, make the shopping list, get the family's OK.

## Stack

Next.js (App Router) with React and TypeScript, Tailwind, Neon Postgres with Drizzle, Neon Auth (email and password plus a 6-digit email code), hosted on Vercel. The interface and all recipes are English only. Season data starts with France.

## Core concepts

- **Family:** the group that shares plans, favourites and recipes. Everyone belongs to exactly one, created at sign-up, so there is never a "no family" case.
- **Household member:** a person who eats. No account needed (children, say). The number of members is the family's usual head count.
- **Recipe:** title, ingredients with quantities, steps, type, cuisine, servings, prep time and batch info. One shared library for everyone.
- **Ingredient:** a canonical item ("leek") with a shopping category and allergen flags. Seasons hang off ingredients. One name per thing: "garlic clove" is saved as garlic counted in cloves, "cm ginger" as ginger by weight (about 5 g a cm), "tbsp dill" as dill by the spoon, so leaving out garlic leaves out all of it.
- **Meal plan:** one per family per week. Each dish is **batch** (cooked once, eaten several times) or **fresh** (quick weekday meal).

## Accounts and family

- New accounts confirm their email with a 6-digit code (valid 10 minutes). Signing in to an unconfirmed account sends a fresh one.
- Account settings: display name, light/dark/system, AI helper access (tokens plus setup steps and copy-the-guide buttons, all in one section), a full data download, change password, delete account. Deleting removes the login, favourites, ratings, comments, tokens and saved links. A family left with no one is deleted. Shared recipes stay, without a name.
- **Invites:** a single-use code or link, valid for 3 days. Entering a code only files a join request; a member of that family has to accept it on the Family page. Joining moves the joiner's recipes, favourites and plan history into the family. Leaving creates a new family of one, and you can only leave a family of two or more.
- **Any member can remove another member.** The removed person gets a family of their own.
- **Guests** can plan without an account. A database row is only created on their first change, and a daily job removes guest data that was never saved or is 60+ days old. A guest's plan is claimed when they sign in, sign up or confirm their email in the same browser.

## Recipes

- **One shared library.** Only the family that created a recipe can edit or delete the base version. Everyone else adapts it through "Our version".
- **Fields:** title, servings, prep minutes, type and cuisine, ingredients (quantity, unit, optional note, optional "served on the side"), steps, freezer-friendly, batch-friendly, fridge days, how it is cooked, hands-on minutes, and an optional source link. No pictures yet.
- **Duplicate check on save:** similar title and mostly the same ingredients. Matches show side by side and the person picks: use the existing recipe, customise it, or "Save mine anyway", which saves a linked **variant**. In the planner a variant group is one card with a "+2 versions" chip.
- **"Our version"** (unlocked by sharing a complete recipe): a family changes quantities or units, removes or adds ingredients and adds a note, without touching the base. One per family per recipe, any member can edit it, only that family sees it. Shopping, search and diet substitutes use it.
- **Pasting ingredients:** one line each (`200 g carrots`, `1 1/2 cups flour`, `1,5 l milk`, `2 leeks, sliced`) is parsed into quantity, unit, name and note. Cups, ounces and pounds convert to ml and g.
- **Import from a web page** prefills the form from the page's recipe data. Only public pages are fetched.
- **Paste a caption or transcript:** the text is split into ingredients and steps, and links, hashtags and emoji are dropped. The result lands in the normal form to review.
- **Recipe addresses:** a readable name, `/recipes/leek-and-potato-soup` (`-2`, `-3` when titles repeat). Renaming a recipe gives it a new address and the old one keeps redirecting, as does the plain id. Saved links (private) keep their id so a private title never appears in a URL. The API returns the readable `url`.
- **Sorting the list:** "Suggested for you" by default (family favourites +3 each, thumbs up +2, thumbs down −2, cooked in the last 6 months +1 up to 3, in season +2, cooked last week −5, two weeks ago −3; the weights live in `lib/domain/scoring.ts`); "Recently added" (newest first) and "Most popular" (most accounts that favourited it, ties newest first, the count shows on the tile). It stays in the URL like the filters.
- **Saved links:** a **private** reference (title, link, note) for a video or social post. Only the owner family sees it. It can go in a plan but adds nothing to the shopping list, and "Add suggestions" never picks it. **Sharing recipes:** two ways, neither saves anything automatically. (1) A plain "Share" button on any library recipe (share sheet, or copy the link). (2) "Share my recipes" on the Recipes page makes one link per person, valid 7 days (a new one replaces the old). Whoever opens it must be signed in (without an account they only get a sign-up / sign-in prompt) and then sees the recipes that person added and their family's "Our version" changes. They choose: favourite any recipe, or copy a version into their own "Our version" (needs the same unlock as making one, never overwrites an existing one). Saved links never appear. The sender gets one bell notification per visitor ("Rita favourited 3 of your recipes and copied 1 version"), updated in place while unread.
- **Delete means archive.** Only the creating family can delete (admins can delete any). The title and ingredients stay so past plans still read correctly.
- **Credit:** shown as "Source: XX" with the sharer's initials, or the full name if they choose. A recipe with a source link shows "Source: host · shared by XX".
- **Starter library:** 210 recipes adapted from public sources. Ingredient lists are kept, methods rewritten, and each links back to its source. Takedown requests go through reports and the admin page.
- **Export:** one button downloads the family's recipes and customisations as JSON.

### Fixed lists

Every categorical field is a dropdown, never free text. The lists live in `web/lib/domain/lists.ts`.

| Field | Values |
|---|---|
| Recipe type | breakfast, lunch, dinner, dessert, snack, soup, side, salad, sauce, drink |
| Cuisine | French, Italian, Spanish, Mediterranean, Middle Eastern, North African, Indian, Chinese, Japanese, Thai, Vietnamese, Korean, Mexican, American, British, Belgian, Other |
| Unit | g, kg, ml, l, tsp, tbsp, piece, clove, bunch, pinch, can, pack |
| Ingredient category (in store-walk order) | vegetables, fruit, herbs, bakery, meat, fish & seafood, dairy & eggs, pantry, spices, frozen, other |
| Diet tag | vegetarian, vegan, gluten-free, lactose-free, nut allergy, egg allergy, shellfish allergy |
| Contains flag | gluten, meat, fish, shellfish, dairy, egg, nuts |

## Seasons

- Produce has in-season months per country. For France they come from the government seasonal calendars (mangerbouger.fr, ADEME), compiled by hand, so check them against the calendar.
- The seasons page shows what is in season this month, with what is just arriving and leaving soon.
- A recipe is **seasonal** when every fresh produce ingredient is in season for the family's country. Other ingredients are ignored, and herbs are never flagged out of season.

## Recommendations

A simple score you can explain, no machine learning:

```
score =  3 × family members who favourited it
       + 2 × thumbs-up − 2 × thumbs-down
       + 1 × times cooked in the last 6 months (max 3)
       + 2 if seasonal now
       − 5 if cooked last week, − 3 if cooked two weeks ago
```

"Recommended" is the top few by score, favourites excluded. Each card gives a short reason ("Favourited by 2 · in season"). Weights are in `web/lib/domain/scoring.ts`.

## Planner

- One plan per family per week, in two groups: **Batch cooking** and **Fresh meals**. No fixed slots.
- Each dish has a number of **meals** (1 to 20) and, optionally, the evenings it is eaten.
- **People:** the usual head count, adjustable per week. Untick members who are away and add guests. Portions to cook = people × meals, and shopping scales by portions divided by recipe servings.
- A counter always shows what is planned ("Batch: 6 · Fresh: 2 · 8 meals"). A weekly target is optional and never enforced.
- **Limits:** from 20 meals a warning says the week looks like a lot of work. From 30 meals nothing more can be added. The API caps a plan at 40 dishes.
- **Working week:** Home, Plan, Shopping and "Add to plan" all use the same week: next week once it has dishes or while this week is empty, otherwise this week.
- **Picker:** Favourites, Recommended, Seasonal, then everything else (empty sections hidden). Filter by type, cuisine, quick and freezer-friendly. Search by title or ingredient. Each card has Add to batch and Add to fresh, plus tags (Last week, 2 weeks ago, In season, Cook on the day, Batch-cook friendly, Freezer-friendly).
- **Add suggestions** fills the week up to its goal (family target, else last week's meals, else 8). It picks mains only (dinner, lunch, soup, salad): roughly one batch dish per four meals, freezer-friendly where possible, the rest quick fresh meals. No repeats from the last two weeks, varied cuisines. Dishes sharing fresh ingredients with the week rank higher, to waste less, but near-copies of a planned dish are skipped. It adds one dessert when four or more meals are missing and there is none. There is no swap: remove picks by hand.
- **Entry actions:** repeat, move between batch and fresh (or drag), remove.
- **Empty week:** a "Where to start" box with batch-cooking tips.
- **Sharing:** approval is optional and nothing waits on it. "Share with family" notifies every other member, and each can approve, edit or comment. Single-person families don't see it. Notifications are in-app (the bell), and read ones are cleared after 90 days.
- **Ratings:** a thumbs-up or down per meal once the week is over.

## Shopping list

Things bought whole (pieces, cloves, bunches, cans, packs) are rounded up on the list ("2 bunches", never "1.3"); weights and volumes round up to a size the shop sells (237 g shows as 250 g, 1.37 kg as 1.4 kg); spoons keep their decimals.

- Built from the plan: quantities summed per ingredient and unit, scaled by portions. Regenerating after plan edits keeps ticks and manual items.
- **Diet-aware split:** when an ingredient clashes with a member's diet and a substitute is known, the quantity is split by headcount. With one gluten-free member in four, 400 g pasta becomes 300 g pasta and 100 g gluten-free pasta. With no known substitute, the full quantity stays.
- Grouped by category in store-walk order. Ticks save at once and are shared across the family. There is no live sync: the list reloads when opened and when the app comes back to the foreground.
- **Units:** weights, volumes and spoons (1 tbsp = 3 tsp) add up across units and show in the friendliest one. Counted units (piece, clove, bunch, can, pack, pinch) never mix with weights or volumes.
- **Pantry staples** (salt, oil) are hidden or collapsed. **Leave-out** ingredients and "served on the side" rows stay off the list. **Weekly items** (fruit, milk) are added every week.
- Each category ends with an "Add an item" row. An "Other" card holds non-food. A copy-as-text button puts the list on the clipboard.
- Max 300 rows per list. Rows are kept for the current plan and the one before, and the list is rebuilt from the plan whenever it is opened.

## Diets and household rules

All editable on the Family and household page.

- **Diets** are tags on members. Diets never hide, warn about or down-rank a recipe; the household adapts. Recipes show a **reminder note** with the substitutes needed ("Gluten-free (Emma): pasta → GF pasta"), and a clash with no substitute links to setting one. Steps are not rewritten.
- **Substitutes:** a shared, read-only list is seeded. A family can set its own, which overrides the shared one for that family only.
- **Allergen flags** are a best guess from ingredient names (`web/lib/domain/allergens.ts`). The app always says to check labels.
- **Portion sizes** per member (child 0.5, teen 0.75, adult 1, up to 2). Shopping and the diet split scale by portions, not heads.
- **Protein goals** per member, plus what breakfast and shakes already give. Recipes get a rough per-portion estimate from ingredients, and show nothing if it can't be worked out honestly. Always labelled as rough.
- **Leave out:** ingredients the family never cooks with. They vanish from recipes and the list, and the recipe says "Left out for your family".
- **Kitchen:** burners, how many dishes can cook at once, batch day (the start time keeps its default of 11:00 and is no longer shown; the API can still set it), and extra kit (oven, Cookeo, slow cooker, pressure cooker, air fryer).
- **Week at a glance:** each evening with its dishes and protein. It warns when a batch dish is past its safe fridge days (freeze it) or eaten before the batch day.
- **Fish rule** (a checkbox, on by default): fish and shellfish dishes are cooked on the day, never batch. The Batch button is disabled, the server moves them to fresh, suggestions never batch them, and the week nudges towards one or two fish meals. Sauces, stocks and pastes don't count: fish sauce keeps its allergen flag but doesn't make a dish a fish dish.
- **Batch session order** (`/plan/{week}/session`): schedules the batch dishes from the start time, longest first, without double-booking the oven, going past the burners or running more dishes at once than the family's limit. It ends with cooling, labelling and storage reminders.
- **Household profile for AI:** a button copies a plain-words profile for pasting into an AI chat. `GET /api/v1/household` serves the same.

## AI assistant access

- Each user can create up to five API tokens (stored as SHA-256 hashes, shown once, revocable). A token acts as its owner.
- `/api/v1` lets an assistant read the fixed lists, search and add recipes (with a dry run), read and change household settings, and read a week's plan and add or remove dishes. It cannot touch accounts or family membership.
- Duplicates answer `409` until the person decides (`onDuplicate`: `skip` or `variant`). Limits: 60 recipes an hour and 200 a day per user, 600 calls an hour per token.
- The guide for assistants is `web/public/skills.md`, served at `/skills.md`. It tells the assistant to show the finished recipe first and say which parts it wrote or guessed.

## Rewards

Each complete recipe a user shares (3+ ingredients, 2+ steps, not deleted) counts, however it was added.

| Recipes | Reward |
|---|---|
| 1 | "Our version" |
| 5, 10, 15, 25 | 1 to 4 stars next to the name |
| 25 | Also an anonymous look at how others changed your recipes ("Version 1: adds X, skips Y"), no names or links |

Before that, a teaser says how many versions exist. Rewards are recognition and light perks only. Thresholds are in `web/lib/domain/rewards.ts`.

## Moderation

- Anyone signed in can **report** a recipe that isn't theirs (spam, offensive, copied without credit, wrong or unsafe, other, plus a note). One report per person per recipe. Three different open reports **hide** it from the library, planner, search and rewards until an admin looks. The owner is notified and can still edit it, and existing plans keep showing the title.
- **Admins** are the emails in `ADMIN_EMAILS`. On `/admin` they can hide a reported recipe, show it again (clears the reports), keep it (dismisses the reports) or delete it for everyone. Every recipe page also has **Delete (admin)**.

## Security

The rules for contributors are in `AGENTS.md`. In short:

- All database access is server-side. Every action starts by identifying the caller, and the family always comes from the session, never from input.
- Anything addressed by an id from the client is re-checked against the caller's family. Missing or foreign ids answer "Not found".
- Recipes are readable by every signed-in user (private saved links only by their owner family). Only the owner edits a base recipe. Customisations belong to their family. Ingredients, substitutes and seasons are global: users can add ingredients but not edit or delete them.
- Rate limits live in Postgres (sign-in, sign-up, email codes, imports, saves, comments, guests, API). The numbers are in code.
- Expected failures (a rate limit, bad input) show next to the form, not on the error page.
- Security headers and a CSP are set in `web/next.config.ts`. Links in emails come from `SITE_URL`.
- Anything new that stores personal data goes into `deleteAccountData` and the privacy page.

## Data

The schema is in `web/lib/db/schema.ts`; `DATABASE.md` covers tables, integrity rules and indexes. The "last week / 2 weeks ago" tags and the history on Home are queries over `meal_plans` and `plan_entries`.

## Not built yet

Copying a past week, email notifications, seasons for countries other than France, and recipe pictures.

## Out of scope

Nutrition and calories, AI-generated recipes, push notifications, several families per user, cost tracking, supermarket integrations, offline mode, a translated interface.

## Design direction

- Soft and neutral: near-white background, white cards, hairline borders, soft diffuse shadows (no hard offset shadows), generous radii.
- Colours mean one thing each. Orange is batch cooking, dusty blue is fresh meals, sage is seasonal, done or diet notes, pink is favourites and "last week". Coral or red is only for delete and negative actions, yellow only for warnings. No purple.
- Olive is the primary action (buttons, active tab, notification dot), one per screen.
- Chips, tags and meal rows use light tints, and section labels carry a small full-strength dot. Exact colours for light and dark are the tokens in `web/app/globals.css`. Dark follows the system, with a manual choice in settings. Muted text is raised in dark so it passes contrast on the tints.
- Type: Bricolage Grotesque for headings, Figtree for body. Icons: Lucide (a cart, not a bag).
- Fluid and mobile first: one column and a bottom tab bar on phones, two columns on tablets, three on desktop with content capped around 1320px.
- Main nav: Home, Plan, Shopping, Recipes. The account button (avatar and name) sits top right with the bell beside it. Its menu has Account settings, Family and household, and Sign out.
- Labels: "Batch cooking", "Fresh meals", "Save mine anyway". Tap targets are at least 44px.
- Accessibility: a skip link, a visible focus ring, reduced motion respected, text contrast of at least 4.5:1 in both themes, labels on every input, `role="alert"` and `role="status"` for messages, a page title on every page.
