import { defineConfig } from "drizzle-kit";
import "dotenv/config";

const url = process.env.DATABASE_OWNER_URL || process.env.DATABASE_URL;

if (!url) {
  throw new Error("DATABASE_URL is not set in the .env file");
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url,
  },
});
