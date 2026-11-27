# Platter: guide for AI assistants

You are helping a person who uses **Platter**, a weekly meal planner for batch-cooking households. This file tells you what the app does and how to **add recipes to their account on their behalf**. Read all of it before your first call.

**Base URL:** the origin this file was served from (for example `https://platter.example`). All API paths below are relative to it.

## What Platter is

- A shared **recipe library** (every user sees every recipe) plus a private **family** per person or household.
- A **weekly plan** per family: *batch cooking* meals (cooked once, eaten several times, usually freezer-friendly) and *fresh meals* (quick, under about 30 minutes).
- A **shopping list** built from the plan, scaled by people and portions, grouped by supermarket section, with diet-aware splitting.
- **Seasonality** (France) so in-season recipes are suggested first.
- Per-person **diet tags** (vegetarian, vegan, gluten-free, lactose-free, nut / egg / shellfish allergy) with personal substitutes.

## What you can do through the API

These things, as the user, with a token they created:

| Call | Purpose |
|---|---|
| `GET /api/v1/meta` | Fixed lists and limits (public, no token) |
| `GET /api/v1/me` | Who the token belongs to, how many recipes they have shared |
| `GET /api/v1/household` | Who eats here (portion sizes, diets, protein goals), what to leave out of recipes, weekly routine items, the kitchen. Add `?format=md` for a readable profile |
| `PATCH /api/v1/household` | Change the household's settings (see below) |
| `GET /api/v1/recipes?q=…` | Search the library by title or ingredient. Each hit says whether it suits batch cooking or freezing, how long it keeps, how it is cooked and whether it contains fish |
| `POST /api/v1/recipes/check` | Dry run: validate a recipe and list likely duplicates, writes nothing |
| `POST /api/v1/recipes` | Add a recipe |
| `GET /api/v1/plans/{week}` | The week's plan: dishes, evenings, meals planned against the goal (`{week}` is any date in that week, like `2026-12-05`) |
| `POST /api/v1/plans/{week}/entries` | Put a dish in the week: `{ "recipeId", "kind": "batch" \| "fresh", "meals"?, "days"? }` (`days` are evenings, 0 = the first day of the plan week) |
| `DELETE /api/v1/plans/{week}/entries/{id}` | Take a dish out of the week |

You **cannot** read or change shopping lists, family members, settings, accounts or other people's data, and there is no database access. If the user asks for something else, tell them to do it in the app.

## Changing the household's settings

Only when the user asks (for example "we never cook with garlic" or "Lou eats half a portion"). `PATCH /api/v1/household` takes any of these sections and returns the updated household plus anything it had to skip:

```json
{
  "rules": { "fishOnTheDay": true, "mealTarget": 10 },
  "kitchen": { "burners": 4, "maxParallel": 3, "batchStart": "11:00", "batchDay": 0, "extras": ["oven", "cookeo"] },
  "members": {
    "add": [{ "name": "Lou", "portion": 0.5, "proteinTarget": null, "proteinOther": 0, "dietTags": [] }],
    "update": [{ "id": "<member id from GET /household>", "portion": 0.75 }],
    "remove": ["<member id>"]
  },
  "leaveOut": { "add": ["garlic", "onion"], "remove": [] },
  "pantry": { "add": ["olive oil"], "remove": [] },
  "routine": { "add": [{ "label": "Skyr", "amount": "7 pots", "category": "dairy & eggs" }], "remove": ["<routine item id>"] }
}
```

- `portion` is 0.25 to 2 (child 0.5, adult 1). `batchDay` is a weekday number (0 = Sunday … 6 = Saturday) or `null` for the first day of the plan week. `dietTags` come from `/api/v1/meta`.
- Ingredient names in `leaveOut` and `pantry` must already exist in the library; unknown ones come back in `skipped`.
- Change only what the user asked for. Read the household first (`GET /api/v1/household`) so you update by id instead of adding duplicates, and tell the user exactly what you changed.
- You cannot change accounts, passwords, who is in the family or other people's data.

## Planning a week for this household

Only when the user asks for a menu.

1. `GET /api/v1/household?format=md` and read it first. It is the household's own rules. Follow them.
2. `GET /api/v1/plans/{week}` to see what is already planned and how many meals are still to go.
3. Search recipes (`GET /api/v1/recipes?q=`) and pick dishes. Prefer `batchFriendly` and `freezerFriendly` dishes for batch cooking, quick ones for fresh meals, and use the recipe's `fridgeDays` to decide which evenings a batch dish can safely be eaten (it is cooked on the batch day).
4. **If the household has the fish rule on** (`fishOnTheDay` in the household), fish and shellfish (`fish: true`) are never batch dishes: cook them on the day they are eaten. The API also moves them to fresh for you. If it is off, treat fish like any other dish.
5. Add each dish with `POST …/entries`, with the evenings it will be eaten (`days`). Keep to the household's meal goal, repeat a few dishes rather than adding many, and respect the people who eat (diets, portion sizes, the kitchen limits).
6. Tell the user what you planned and why, and anything you could not fit. Never remove dishes they added themselves unless they asked.

Rules that come up in the household profile are not suggestions. If it says to leave out an ingredient, never write it into a recipe you add for them (an optional side such as "fried onions" is fine, marked `"optional": true`).

## Authentication

The user creates a token in Platter: **Account settings → AI assistant access → Create token**. It looks like `pl_…`. Send it on every call except `/api/v1/meta`:

```
Authorization: Bearer pl_xxxxxxxxxxxx
```

Rules for tokens:
- Treat it like a password. Never print it back, never put it in a recipe, a URL, a log or a file you share.
- It acts as the user. Everything you add appears under their account.
- If you get `401`, ask the user for a new token. Do not retry in a loop.
- The user can revoke it at any time.

## Before you start: get consent

- Ask the user **what** to import (which recipes, from where) before you write anything.
- For more than 3 recipes, show the list first and wait for a yes.
- Never add anything the user did not ask for. Never import the same dish twice.

## The workflow

1. `GET /api/v1/meta` once to learn the allowed values.
2. `GET /api/v1/me` to confirm the token works.
3. Build the recipe object (rules below) from the source the user gave you.
4. `GET /api/v1/recipes?q=<main words of the title>` and glance at the results.
5. **Check it first.** Show the user the finished recipe (title, servings, ingredients with quantities, steps) and say where each part came from: a page you read, or something you wrote or filled in yourself (a missing method, converted units, guessed quantities, allergen flags). Wait for their OK before anything is written. AI-written details are plausible, not tested: the user checks quantities, times, temperatures and allergens before the recipe joins the shared library.
6. `POST /api/v1/recipes/check` with your recipe. Fix any `422` problems.
7. If `duplicates` is not empty, **tell the user** and let them choose: use the existing recipe, or add yours as another version.
8. `POST /api/v1/recipes`. By default a likely duplicate answers `409`; resend with `"onDuplicate": "skip"` (keep the existing one) or `"variant"` (add as another version) only after the user decided.
9. Report back with the `url` from the response. Mention `recipesShared` if the user cares about rewards.

## The recipe object

```json
{
  "title": "Leek and potato soup",
  "servings": 6,
  "prepMinutes": 35,
  "type": "soup",
  "cuisine": "French",
  "freezerFriendly": true,
  "batchFriendly": true,
  "fridgeDays": 3,
  "sourceUrl": "https://example.com/leek-soup",
  "instructions": [
    "Soften the sliced leeks in butter for 8 minutes without colouring.",
    "Add the diced potatoes and the stock, then simmer for 20 minutes.",
    "Blend until smooth and season."
  ],
  "cookWith": ["hob"],
  "handsOnMinutes": 20,
  "ingredients": [
    { "name": "leek", "quantity": 3, "unit": "piece", "category": "vegetables", "note": "sliced" },
    { "name": "potato", "quantity": 500, "unit": "g", "category": "vegetables" },
    { "name": "butter", "quantity": 30, "unit": "g", "category": "dairy & eggs", "contains": ["dairy"] },
    { "name": "vegetable stock", "quantity": 1, "unit": "l", "category": "pantry" }
  ]
}
```

Optional fields:
- `"onDuplicate": "ask" | "variant" | "skip"` (default `ask`).
- `"cookWith"`: how it is cooked, any of hob, oven, cookeo, slow cooker, pressure cooker, air fryer, no cooking (used to order a batch-cooking session). `"handsOnMinutes"`: the active time.
- Per ingredient `"optional": true` for something served on the side (kept off the shopping list).
- `"shareFullName": true | false` (default `false`). Every recipe shows who shared it as "Source: " plus **initials** (for example `AT`). Set this to `true` **only if the user told you** they want their full name shown. Never decide this for them.

### Required fields

`title`, `servings`, `prepMinutes`, `type`, `cuisine`, `instructions`, `ingredients`. Unknown fields are rejected (`422`), so do not invent keys.

### Fixed values (always confirm with `/api/v1/meta`)

- **type:** breakfast, lunch, dinner, dessert, snack, soup, side, salad, sauce, drink
- **cuisine:** French, Italian, Spanish, Mediterranean, Middle Eastern, North African, Indian, Chinese, Japanese, Thai, Vietnamese, Korean, Mexican, American, British, Belgian, Other
- **unit:** g, kg, ml, l, tsp, tbsp, piece, clove, bunch, pinch, can, pack (or `null`)
- **category** (shopping section): vegetables, fruit, herbs, bakery, meat, fish & seafood, dairy & eggs, pantry, spices, frozen, other
- **contains** (allergen flags): gluten, meat, fish, shellfish, dairy, egg, nuts

### Limits

Title 200 characters. Servings 1 to 100. `prepMinutes` 0 to 1440. `fridgeDays` 0 to 60 or `null`. 3 to 100 steps, each 15 to 2000 characters (a full sentence). Up to 150 ingredients, of which at most 25 may be names the library does not know yet (use the usual names, such as “red onion”; new names are limited to 60 an hour). Ingredient name 120 characters, note 200. Body 200 KB.

A week's plan holds at most 30 meals (and 40 dishes): adding more answers `409 plan_full`.

## Rules for good recipes

**Title**
- **Always English.** The app is English only: translate the title of a recipe written in another language (`Soupe de poireaux et pommes de terre` becomes `Leek and potato soup`). Use the usual English dish name; keep the original only when it is the name everyone uses and has no real equivalent (`quiche Lorraine`, `ratatouille`, `tiramisu`). Plain sentence case, no emoji, no “best ever”.

**Ingredients**
- **English, lowercase, singular, generic names:** `leek`, `chicken thigh`, `plain flour`. Not `2 large Leeks`, not brand names, not French names (translate them).
- One line per ingredient. Quantity is a **number** (`0.5`, not `"1/2"`), the unit is one of the fixed units, and the preparation goes in `note` (`"finely chopped"`).
- Convert other units: cups, oz, lb, fl oz to g, kg, ml or l. Round sensibly (1 cup flour is about 125 g, 1 stick of butter is 113 g). If you cannot convert reliably, use `piece` or `pinch` and say so in `note`.
- Whole items use `piece` (`"quantity": 2, "unit": "piece"`). Garlic is `clove`. Herbs are often `bunch`.
- Unknown amount ("to serve", "a little oil"): `"quantity": null, "unit": null` and put the hint in `note`.
- Do not repeat an ingredient. If it appears twice in the source (for example butter for the sauce and for the base), add the quantities together.
- Set `category` correctly, it decides where the item appears in the shopping list.
- Set `contains` when you know it (gluten in flour, pasta, bread, soy sauce, stock cubes; dairy in milk, butter, cheese, cream, yoghurt; egg in eggs and mayonnaise; nuts in almonds, walnuts, peanuts and so on; meat, fish, shellfish accordingly). The app also guesses, but a correct flag protects people with allergies. Leave `[]` for plain produce.

**Quantities and servings**
- `servings` must match what the quantities make. If the source says "serves 4", use 4. Do not scale quantities to a different number without telling the user.
- Quantities are for the **whole recipe**, not per person.

**Steps: write a method people actually enjoy following**
- `instructions` is an ordered list, **3 to about 10 steps**, one action group per entry. Plain text only: no numbering ("1." is added by the app), no markdown, no HTML, no emoji.
- Write them **in your own words**, warm and clear, like a friendly cook talking a friend through it. Do **not** paste a website's or book's method verbatim. Ingredient lists and facts are fine; copyrighted prose is not.
- Each step should say **what to do, how long, and how to tell it is done**: "Soften the sliced leeks in butter over a low heat for about 8 minutes, until they are glossy and sweet but not browned."
- Put steps in the order a cook works. Start with prep that can be done while something heats ("Heat the oven to 200 °C"), mention temperatures and pan sizes when they matter, and finish with serving, resting or storing ("Cool, then freeze in single portions").
- Refer to ingredients by the same names as in the ingredient list and say when to use only part of an amount ("add half the stock").
- If the source has a thin or missing method (only ingredients, a photo, a video), **write a complete, sensible method yourself** and tell the user you wrote it so they can check it before they cook.
- Batch dishes: add a closing step on cooling, portioning and storing (fridge days, freezing).
- At least 3 steps are required by the API; at least 3 ingredients and 2 steps are needed for the recipe to count toward the user's rewards.

**Batch and fresh flags**
- `batchFriendly: true` for dishes that taste as good reheated and can be cooked in bulk (stews, soups, curries, chilli, bakes, sauces).
- `freezerFriendly: true` only if the dish freezes well (not salads, not most fried food). `fridgeDays` is how long it keeps cooked (usually 2 to 4).
- Fresh/quick meals are recognised by `prepMinutes <= 30`. Be honest about the total time.

**Source**
- If the recipe comes from a web page, set `sourceUrl` to its public `http(s)` URL so people can find the original. Leave `""` for the user's own recipes.

**One recipe per dish.** Do not bundle a main and its side into one recipe, and do not add "variations" as separate recipes unless the user asks for them.

## Responses

- `201` created: `{ "id", "url", "countsTowardRewards", "recipesShared" }`
- `200` with `"skipped": true`: you asked to skip and an existing recipe was found.
- `409 possible_duplicate`: `matches` lists up to 3 similar recipes (`title`, `titleSim`, `ratio` of shared ingredients, `onlyInDraft`, `onlyInBase`). Ask the user.
- `422 invalid_recipe`: `details` is a list of `{ path, message }`. Fix them and retry once.
- `401 unauthorized`: bad or revoked token. Ask the user.
- `422 too_many_new_ingredients`: too many unfamiliar ingredient names in one go. Check spelling and use common names.
- `409 plan_full`: the week already holds 30 meals. Tell the user instead of removing dishes.
- `429 rate_limited`: stop and wait. Limits: 60 recipes per hour and 200 per day per user, 600 API calls per hour per token.
- Error shape: `{ "error": { "code", "message" } }`.

## Example calls

```bash
BASE=https://platter.example   # the origin this file came from
TOKEN=pl_...                   # the user's token, never echo it

curl -s $BASE/api/v1/meta
curl -s -H "Authorization: Bearer $TOKEN" "$BASE/api/v1/recipes?q=leek"

curl -s -X POST $BASE/api/v1/recipes/check \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d @recipe.json

curl -s -X POST $BASE/api/v1/recipes \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d @recipe.json
```

## Rewards

The app thanks people for sharing: every complete recipe a user adds (3+ ingredients and 2+ steps, not deleted) counts, whether added by hand or by you. The first one unlocks "Our version" (personalising any recipe). 5, 10, 15 and 25 recipes earn 1, 2, 3 and 4 stars next to their name, and 25 also unlocks an anonymous look at how other cooks twisted their recipes. Never pad recipes or add junk to reach a number: incomplete or duplicate recipes do not count, and the user can delete them.

## Etiquette checklist

- [ ] The user asked for this import and approved the list.
- [ ] The title is in English (translated if the source is not).
- [ ] Names are English, lowercase, singular; units are from the fixed list.
- [ ] Steps are in your own words, with times and doneness cues, and I told the user if I wrote the method myself.
- [ ] I showed the user the finished recipe, said which parts I wrote or guessed, and got their OK before writing.
- [ ] You checked for duplicates and told the user about any.
- [ ] You never revealed the token.
- [ ] You reported the recipe URLs back.
