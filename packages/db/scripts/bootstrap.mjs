import "dotenv/config";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const packageDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const {
  DATABASE_URL: applicationUrl,
  DATABASE_OWNER_URL: ownerUrl,
  DB_APP_STATEMENT_TIMEOUT_MS: statementTimeoutEnv,
  DB_APP_IDLE_IN_TRANSACTION_TIMEOUT_MS: idleTimeoutEnv,
} = process.env;
const databaseUrl = ownerUrl || applicationUrl;
if (!databaseUrl) {
  console.error("DATABASE_URL is not set (see packages/db/.env.example)");
  process.exit(1);
}

function applicationLogin() {
  if (!applicationUrl || applicationUrl === databaseUrl) return null;
  const parsed = new URL(applicationUrl);
  if (decodeURIComponent(parsed.username) !== "calibra_app") return null;
  return { password: decodeURIComponent(parsed.password) };
}

const DEFAULT_STATEMENT_TIMEOUT_MS = 120_000;
const DEFAULT_IDLE_IN_TRANSACTION_TIMEOUT_MS = 60_000;

function timeoutFromEnv(name, raw, fallback) {
  raw = raw?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) {
    console.error(`${name} must be a whole number of milliseconds (0 = off).`);
    process.exit(1);
  }
  return value;
}

async function ensureApplicationLogin(sql) {
  const login = applicationLogin();
  if (!login) return;
  if (!login.password) {
    console.error(
      "DATABASE_URL names calibra_app without a password; the role cannot be given a login.",
    );
    process.exit(1);
  }
  await sql.unsafe(`
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'calibra_app') THEN
        CREATE ROLE calibra_app;
      END IF;
    END $$`);
  const [{ statement }] = await sql`
    select format('ALTER ROLE calibra_app LOGIN PASSWORD %L', ${login.password}::text) as statement`;
  await sql.unsafe(statement);
  console.log(
    "Role calibra_app: login enabled with the password of DATABASE_URL.",
  );

  const statementTimeout = timeoutFromEnv(
    "DB_APP_STATEMENT_TIMEOUT_MS",
    statementTimeoutEnv,
    DEFAULT_STATEMENT_TIMEOUT_MS,
  );
  const idleTimeout = timeoutFromEnv(
    "DB_APP_IDLE_IN_TRANSACTION_TIMEOUT_MS",
    idleTimeoutEnv,
    DEFAULT_IDLE_IN_TRANSACTION_TIMEOUT_MS,
  );
  await sql.unsafe(
    `ALTER ROLE calibra_app SET statement_timeout = ${statementTimeout}`,
  );
  await sql.unsafe(
    `ALTER ROLE calibra_app SET idle_in_transaction_session_timeout = ${idleTimeout}`,
  );
  console.log(
    `Role calibra_app: statement_timeout=${statementTimeout} ms, idle_in_transaction_session_timeout=${idleTimeout} ms.`,
  );
}

const drizzleKitBin = path.join(
  path.dirname(createRequire(import.meta.url).resolve("drizzle-kit")),
  "bin.cjs",
);
function drizzleKit(args) {
  execFileSync(process.execPath, [drizzleKitBin, ...args], {
    cwd: packageDir,
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: databaseUrl },
  });
}

function runDataMigrations() {
  let tsxCli;
  try {
    tsxCli = createRequire(import.meta.url).resolve("tsx/cli");
  } catch {
    console.log(
      "Data migrations not run here (tsx is not installed); `init` runs them.",
    );
    return;
  }
  execFileSync(
    process.execPath,
    [tsxCli, path.join(packageDir, "scripts/data-migrate.ts")],
    {
      cwd: packageDir,
      stdio: "inherit",
      env: { ...process.env, DATABASE_URL: databaseUrl },
    },
  );
}

const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });

try {
  const [{ count }] = await sql`
    select count(*)::int as count
    from information_schema.tables
    where table_schema = 'public'
  `;

  if (count > 0) {
    console.log("Existing database: applying pending migrations.");
    await sql.end();
    drizzleKit(["migrate"]);
    runDataMigrations();
    const after = postgres(databaseUrl, { max: 1, onnotice: () => {} });
    try {
      await ensureApplicationLogin(after);
    } finally {
      await after.end({ timeout: 5 }).catch(() => {});
    }
    process.exit(0);
  }

  console.log("Empty database: pushing the schema from src/schema.ts.");
  drizzleKit(["push", "--force"]);

  console.log("Applying sql/schema-extras.sql.");
  await sql.unsafe(
    readFileSync(path.join(packageDir, "sql/schema-extras.sql"), "utf8"),
  );

  console.log("Recording existing migrations as applied.");
  const journal = JSON.parse(
    readFileSync(path.join(packageDir, "drizzle/meta/_journal.json"), "utf8"),
  );
  await sql`create schema if not exists drizzle`;
  await sql`
    create table if not exists drizzle.__drizzle_migrations (
      id serial primary key,
      hash text not null,
      created_at bigint
    )
  `;
  for (const entry of journal.entries) {
    const contents = readFileSync(
      path.join(packageDir, "drizzle", `${entry.tag}.sql`),
      "utf8",
    );
    const hash = createHash("sha256").update(contents).digest("hex");
    await sql`
      insert into drizzle.__drizzle_migrations (hash, created_at)
      values (${hash}, ${entry.when})
    `;
  }
  await ensureApplicationLogin(sql);
  console.log(
    `Database ready (${journal.entries.length} migrations recorded).`,
  );
} finally {
  await sql.end({ timeout: 5 }).catch(() => {});
}
