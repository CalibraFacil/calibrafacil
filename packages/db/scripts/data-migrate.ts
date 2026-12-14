import "dotenv/config";
import { runDataMigrationsAt } from "../src/data-migrations";

const url = process.env.DATABASE_OWNER_URL || process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set (see packages/db/.env.example)");
  process.exit(1);
}

const applied = await runDataMigrationsAt(url, (line) => console.log(line));
console.log(
  applied.length > 0
    ? `Data migrations applied: ${applied.join(", ")}.`
    : "Data migrations: up to date.",
);
