# Platter

A weekly meal planner for households that batch cook. Plan the week, share the plan with the family, and get a shopping list that scales to the people eating.

## Features

- Weekly planner with batch and fresh meals, repeat counts and per-dish evenings
- Shopping list that adds up units, splits by diet and skips pantry staples
- Shared recipe library, with private "Our version" adaptations per household
- Household profiles: portion sizes, diets with personal substitutes, ingredients to leave out, kitchen setup
- Seasonal produce hints and plan suggestions
- Recipe import from a web page, pasted text or a saved link, with duplicate detection
- Plan sharing, approvals, comments and invites
- Guest mode: plan without an account, keep it when you sign up
- JSON API and a token system for adding recipes from an AI assistant (see `web/public/skills.md`)
- Data export and account deletion

## Stack

- Next.js 16 (App Router), React 19, Tailwind CSS 4, TypeScript
- Postgres on Neon, Drizzle ORM
- Neon Auth for sign-in
- Vercel for hosting

## Requirements

- Node.js 22 or newer
- A Neon project with Neon Auth enabled
- Docker, only for the integration test

## Getting started

```bash
git clone <repository-url>
cd platter/web
cp .env.example .env.local   # then fill it in, see below
npm install
cd ../db
npm install
npm run migrate
npm run seed
npm run seed:recipes
cd ../web
npm run dev
```

`db/seed/` (starter recipes, ingredients, the recipe library) is kept out of git, so a fresh clone needs that folder copied in before `npm run seed` and `npm run seed:recipes` work. Without it, stop after `npm run migrate`: the app starts but has no reference data or recipes.

The app runs at http://localhost:3000.

### Environment

`web/.env.local`:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Pooled Postgres connection string |
| `DATABASE_URL_UNPOOLED` | Direct connection string, used for migrations |
| `NEON_AUTH_BASE_URL`, `NEON_AUTH_JWKS_URL` | Neon Auth endpoints |
| `NEON_AUTH_COOKIE_SECRET` | 32+ random characters (`openssl rand -base64 32`) |
| `CRON_SECRET` | Bearer token for the daily guest cleanup job |
| `SITE_URL` | Public address, used in password-reset emails |
| `ADMIN_EMAILS` | Comma-separated emails that can moderate recipes |
| `NEXT_PUBLIC_CONTACT_EMAIL` | Optional contact address shown on the privacy page |
| `NEXT_PUBLIC_OPERATOR_NAME` | Optional name of whoever runs the site, shown on the privacy page |

Do not point a development environment at a database you care about. The reset and smoke-test scripts wipe whatever they are pointed at.

## Scripts

In `web/`:

| Command | |
|---|---|
| `npm run dev` | Development server |
| `npm run build`, `npm run start` | Production build and server |
| `npm run lint` | ESLint |
| `npm test` | Unit tests |

In `db/`:

| Command | |
|---|---|
| `npm run generate` | Create a migration after changing `web/lib/db/schema.ts` |
| `npm run migrate` | Apply migrations |
| `npm run seed` | Reference data: produce seasons, pantry items, substitutes |
| `npm run seed:recipes` | Starter recipes (safe to re-run) |
| `npm run backfill-slugs` | Readable addresses for recipes that have none (run once after the slug migration, safe to repeat) |
| `npm run merge-ingredients` | Folds spelling variants ("garlic clove", "cm ginger") into the real ingredient; dry run unless given `--apply` |
| `npm run reset` | Wipe, migrate and reseed the database in `.env.local` |
| `npm run smoke` | Integration test against a local Postgres |
| `npm run flag-allergens`, `npm run clean-guests`, `npm run seed-protein` | Maintenance scripts, dry runs unless given `--apply` |

## Testing

```bash
cd web
npx tsc --noEmit
npm run lint
npm test
```

The smoke test covers the server logic: recipes, plans, sharing, invites, API tokens, rate limits and authorization. It deletes everything in the database it runs against, so it only accepts a local one:

```bash
docker run -d --name platter-pg -e POSTGRES_PASSWORD=pw -p 55432:5432 postgres:16-alpine
docker exec platter-pg psql -U postgres -c "create database mp"
cd db
export DATABASE_URL=postgres://postgres:pw@localhost:55432/mp
npm run migrate && npm run seed && npm run smoke
docker rm -f platter-pg
```

It should end with `SMOKE OK`.

## Project structure

```
web/
  app/              Pages, server actions, route handlers (app/api/v1 is the public API)
  components/       UI components
  lib/domain/       Pure logic, no database access
  lib/server/       Database reads and writes, auth, rate limits
  lib/db/schema.ts  Drizzle schema
  public/skills.md  Guide for AI assistants using the API
db/
  migrations/       SQL migrations
  scripts/          Seed, reset, smoke test and maintenance scripts
  seed/             Seed data (not in git, copy it in from the maintainer)
docs/               Specification and database notes
```

## Deployment

The app deploys from `web/` to Vercel. Set the same environment variables as above and add the production address to the trusted domains in the Neon Auth settings. Vercel does not run migrations: apply them with `npm run migrate` from `db/` before deploying a change that needs one. A daily cron job (`web/vercel.json`) clears abandoned guest data.

### CI and releases

`.github/workflows/ci.yml` runs on every pull request and every push to `main`: typecheck, lint and the unit tests (`web/`). A push to `main` then deploys to production **only if those pass**; a failing run never goes live. Pull requests and other branches still get Vercel preview deployments. Vercel's own automatic deploy of `main` is switched off in `web/vercel.json` (`git.deploymentEnabled`), so GitHub Actions is the only way production changes.

One-time setup, in the GitHub repository under Settings, Secrets and variables, Actions:

| Secret | Where to find it |
|---|---|
| `VERCEL_TOKEN` | Vercel, Account Settings, Tokens: create one |
| `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` | `orgId` and `projectId` in `.vercel/project.json` after running `npx vercel link` in the repository root (or Vercel project Settings, General) |

Also make the project's **Root Directory** `web` in Vercel (Settings, General). Until the secrets exist, the deploy job fails with a clear message and production stays as it is. The smoke test is not part of CI (it needs the starter data kept out of git); run it locally before changes to `lib/server/`. Migrations stay manual: run `npm run migrate` before merging a change that needs one.


## Data

Starter recipes are adapted from public sources. Ingredient lists are kept, methods are rewritten, and every recipe links back to its source. Anyone signed in can report a recipe, and administrators can hide or delete it.

## Documentation

- [docs/SPEC.md](docs/SPEC.md): product specification and data model
- [docs/DATABASE.md](docs/DATABASE.md): schema, indexes and retention
