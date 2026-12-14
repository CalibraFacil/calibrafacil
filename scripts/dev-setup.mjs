#!/usr/bin/env node
// One-command local setup: `pnpm setup:dev` (add `--reset` to start from scratch).
//
//   1. checks the toolchain (Node 24+, pnpm, Bun, Docker Compose)
//   2. creates apps/api/.env and packages/db/.env from their examples, with
//      freshly generated secrets (existing files are never overwritten)
//   3. starts docker-compose.yml (Postgres, S3, Mailpit, Gotenberg)
//   4. builds (new database) or migrates (existing database) the schema
//   5. creates the storage buckets
//   6. seeds the catalogs and a demo laboratory you can sign in to, filled with
//      made-up work (customers, instruments, three months of calibrations with
//      issued certificates, quality records; about two minutes — `--no-demo`
//      skips it)
//
// Safe to re-run: every step is idempotent.
import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { tsImport } from "tsx/esm/api";
import { composePorts } from "./compose-ports.mjs";
import { run as runCommand } from "./lib/script-helpers.mjs";
import { splitDatabaseRoles } from "./role-split.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const reset = process.argv.includes("--reset");
const skipDemo = process.argv.includes("--no-demo");
const isWindows = process.platform === "win32";

const step = (message) => console.log(`\n▸ ${message}`);
const fail = (message) => {
  console.error(`\n✗ ${message}`);
  process.exit(1);
};

function run(command, args, options = {}) {
  try {
    runCommand(command, args, { cwd: root, ...options });
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
  }
}

function hasCommand(command, args = ["--version"]) {
  try {
    execFileSync(command, args, { stdio: "ignore", shell: isWindows });
    return true;
  } catch {
    return false;
  }
}

// The same reader the API, the worker and `config:check` use.
const { parseEnvFile: parseEnvContents } = await tsImport(
  "../packages/config/src/env-file.ts",
  import.meta.url,
);

function parseEnvFile(file) {
  return parseEnvContents(readFileSync(file, "utf8")).env;
}

// ── 1. toolchain ──────────────────────────────────────────────────────────────
step("Checking the toolchain");
const nodeMajor = Number(process.versions.node.split(".")[0]);
if (nodeMajor < 24) {
  fail(`Node.js 24+ is required (found ${process.versions.node}).`);
}
if (!hasCommand(isWindows ? "pnpm.cmd" : "pnpm")) {
  fail(
    "pnpm is required: `corepack enable` (or https://pnpm.io/installation).",
  );
}
if (!hasCommand("bun")) {
  fail("Bun is required to run the API: https://bun.sh/docs/installation");
}
if (!hasCommand("docker", ["compose", "version"])) {
  fail(
    "Docker with the Compose plugin is required: https://docs.docker.com/get-docker/",
  );
}
console.log("  Node, pnpm, Bun and Docker Compose found.");

if (!existsSync(path.join(root, "node_modules"))) {
  step("Installing dependencies");
  run(isWindows ? "pnpm.cmd" : "pnpm", ["install"]);
}

// ── 2. env files ──────────────────────────────────────────────────────────────
step("Preparing environment files");
const base64Key = () => randomBytes(32).toString("base64");
const generated = {
  BETTER_AUTH_SECRET: () => randomBytes(48).toString("base64url"),
  CRON_SECRET: () => randomBytes(32).toString("base64url"),
  SIGNING_MASTER_KEY: base64Key,
  INTEGRATIONS_MASTER_KEY: base64Key,
  PUBLIC_API_MASTER_KEY: base64Key,
  EMAIL_DOMAIN_MASTER_KEY: base64Key,
  QUOTE_APPROVAL_CODE_PEPPER: () => randomBytes(32).toString("base64url"),
};

for (const [example, target] of [
  ["apps/api/.env.example", "apps/api/.env"],
  ["packages/db/.env.example", "packages/db/.env"],
]) {
  const targetPath = path.join(root, target);
  if (existsSync(targetPath)) {
    console.log(`  ${target} already exists — left untouched.`);
    continue;
  }
  copyFileSync(path.join(root, example), targetPath);
  const filled = readFileSync(targetPath, "utf8").replace(
    /^([A-Z0-9_]+)=$/gm,
    (line, key) => (generated[key] ? `${key}=${generated[key]()}` : line),
  );
  writeFileSync(targetPath, filled);
  console.log(`  created ${target}`);
}

// An .env written before the role split has the owner in DATABASE_URL
// and no DATABASE_OWNER_URL; the API now refuses that at start-up (row-level
// security is enforced). Rewrite just those two lines, keeping the old value as
// the owner, when it is the development default role.
function upgradeRoleSplit(target) {
  const file = path.join(root, target);
  if (!existsSync(file)) return;
  const result = splitDatabaseRoles(readFileSync(file, "utf8"));
  if (result.status === "current") return;
  if (result.status === "manual") {
    console.warn(
      `  ! ${target}: set DATABASE_URL to the calibra_app login and DATABASE_OWNER_URL to the owner (see DEPLOYMENT.md, "Row-level security").`,
    );
    return;
  }
  writeFileSync(file, result.text);
  console.log(
    `  ${target}: DATABASE_URL is now the calibra_app login, DATABASE_OWNER_URL the owner.`,
  );
}
upgradeRoleSplit("apps/api/.env");
upgradeRoleSplit("apps/worker/.env");

const apiEnv = parseEnvFile(path.join(root, "apps/api/.env"));
const dbEnv = parseEnvFile(path.join(root, "packages/db/.env"));
// The owner runs migrations and seeds; the application logs in as calibra_app.
const ownerUrl = apiEnv.DATABASE_OWNER_URL || dbEnv.DATABASE_URL;

// The optional worker (`pnpm dev:worker`) must share the API's encryption keys.
{
  const workerEnvPath = path.join(root, "apps/worker/.env");
  if (existsSync(workerEnvPath)) {
    console.log("  apps/worker/.env already exists — left untouched.");
  } else {
    const filled = readFileSync(
      path.join(root, "apps/worker/.env.example"),
      "utf8",
    ).replace(/^([A-Z0-9_]+)=$/gm, (line, key) =>
      apiEnv[key] ? `${key}=${apiEnv[key]}` : line,
    );
    writeFileSync(workerEnvPath, filled);
    console.log("  created apps/worker/.env");
  }
}

// ── 3. services ───────────────────────────────────────────────────────────────
const composeEnv = {
  ...process.env,
  ...composePorts({
    ownerUrl,
    r2Endpoint: apiEnv.R2_ENDPOINT,
    environment: process.env,
  }),
};
if (reset) {
  step("Removing containers and volumes (--reset)");
  run("docker", ["compose", "down", "--volumes", "--remove-orphans"], {
    env: composeEnv,
  });
}
step("Starting Docker services");
run("docker", ["compose", "up", "--detach", "--wait"], { env: composeEnv });

// ── 4. schema ─────────────────────────────────────────────────────────────────
step("Waiting for Postgres to accept connections");
{
  const requireFromDb = createRequire(
    path.join(root, "packages/db/package.json"),
  );
  const postgres = requireFromDb("postgres");
  let ready = false;
  for (let attempt = 0; attempt < 60 && !ready; attempt += 1) {
    const sql = postgres(ownerUrl, {
      max: 1,
      connect_timeout: 3,
      onnotice: () => {},
    });
    try {
      await sql`select 1`;
      ready = true;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 1000));
    } finally {
      await sql.end({ timeout: 1 }).catch(() => {});
    }
  }
  if (!ready) fail(`Postgres did not become reachable at ${ownerUrl}`);
}
step("Preparing the database schema");
// As the owner; the calibra_app login is created with the password of the
// application's DATABASE_URL (see packages/db/scripts/bootstrap.mjs).
run(isWindows ? "pnpm.cmd" : "pnpm", ["--dir", "packages/db", "db:bootstrap"], {
  env: {
    ...process.env,
    DATABASE_URL: apiEnv.DATABASE_URL || ownerUrl,
    DATABASE_OWNER_URL: ownerUrl,
  },
});

// ── 5. buckets ────────────────────────────────────────────────────────────────
step("Creating storage buckets");
{
  const requireFromApi = createRequire(
    path.join(root, "apps/api/package.json"),
  );
  const { S3Client, CreateBucketCommand, HeadBucketCommand } =
    requireFromApi("@aws-sdk/client-s3");
  const client = new S3Client({
    endpoint: apiEnv.R2_ENDPOINT,
    region: apiEnv.R2_REGION || "us-east-1",
    forcePathStyle: true,
    credentials: {
      accessKeyId: apiEnv.R2_ACCESS_KEY_ID,
      secretAccessKey: apiEnv.R2_SECRET_ACCESS_KEY,
    },
  });

  for (const bucket of [apiEnv.R2_BUCKET_NAME, apiEnv.R2_MEDIA_BUCKET_NAME]) {
    let ready = false;
    for (let attempt = 0; attempt < 30 && !ready; attempt += 1) {
      try {
        await client.send(new HeadBucketCommand({ Bucket: bucket }));
        ready = true;
        console.log(`  ${bucket} already exists`);
      } catch (error) {
        const status = error?.$metadata?.httpStatusCode;
        if (status === 404 || error?.name === "NotFound") {
          await client.send(new CreateBucketCommand({ Bucket: bucket }));
          ready = true;
          console.log(`  created ${bucket}`);
        } else {
          // The storage container may still be booting.
          await new Promise((resolve) => setTimeout(resolve, 1000));
        }
      }
    }
    if (!ready) fail(`Could not reach the S3 service at ${apiEnv.R2_ENDPOINT}`);
  }
}

// ── 6. seeds ──────────────────────────────────────────────────────────────────
step("Seeding catalogs and the demo laboratory");
// The seeds are operator tooling: they run as the owner.
const seedEnv = {
  ...process.env,
  DATABASE_URL: ownerUrl,
  DATABASE_OWNER_URL: ownerUrl,
};
run("bun", ["src/seed-asset-types.ts"], {
  cwd: path.join(root, "packages/db"),
  env: seedEnv,
});
run("bun", ["scripts/seed-dev-lab.ts"], {
  cwd: path.join(root, "packages/db"),
  env: seedEnv,
});

if (skipDemo) {
  console.log("  --no-demo: leaving the demo laboratory empty.");
} else {
  // Optional by nature (it needs the PDF service and takes a couple of
  // minutes): a failure must not break the setup that already worked.
  step("Filling the demo laboratory with sample work (about two minutes)");
  // The demo drives the real API routes in-process, so it runs with the same
  // two connections as the app: the routes as calibra_app (row-level security
  // binds them), the CLI's own statements on the owner path.
  const demo = spawnSync("bun", ["src/cli/seed-demo.ts"], {
    cwd: path.join(root, "apps/api"),
    env: { ...seedEnv, DATABASE_URL: apiEnv.DATABASE_URL || ownerUrl },
    stdio: "inherit",
    shell: isWindows,
  });
  if (demo.status !== 0) {
    // CI runs this setup to test the stack end to end, so there it must fail.
    if (process.env.CI) fail("The sample data could not be created.");
    console.warn(
      "\n! The sample data could not be created; the laboratory is still usable, just empty.\n" +
        "  Retry with: pnpm --dir apps/api seed:demo",
    );
  }
}

console.log(`
✓ Local environment ready.

  pnpm dev                     start the API (:3000), lab app (:5173) and portal (:5174)

  Lab app      http://localhost:5173   sign in as admin@laboratorio.test
  Inbox        http://localhost:8025   every email (magic links included) lands here
  Storage      ${apiEnv.R2_ENDPOINT}
  Postgres     ${apiEnv.DATABASE_URL}  (the app, as calibra_app; the owner is ${ownerUrl})

  pnpm services:down           stop the containers (data is kept)
  pnpm setup:dev --reset       wipe the containers' data and start over
`);
