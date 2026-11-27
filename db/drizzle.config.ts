import dotenv from "dotenv";
import { defineConfig } from "drizzle-kit";

const explicitUrl = process.env.DATABASE_URL;
dotenv.config({ path: "../web/.env.local" });

export default defineConfig({
  schema: "../web/lib/db/schema.ts",
  out: "./migrations",
  dialect: "postgresql",
  dbCredentials: { url: explicitUrl ?? process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL ?? "" },
});
