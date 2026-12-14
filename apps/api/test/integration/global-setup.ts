import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
import type { GlobalSetupContext } from "vitest/node";
import { assertEphemeralTestDb } from "./guard";

const CONTAINER = `cf-api-int-pg-${process.pid}`;
const dbDir = fileURLToPath(
  new URL("../../../../packages/db", import.meta.url),
);

const TEMPLATE_DB = "calibra_tmpl";

function postgresImage(): string {
  const override = process.env.TEST_POSTGRES_IMAGE;
  if (override) return override;
  const compose = readFileSync(
    new URL("../../../../docker-compose.yml", import.meta.url),
    "utf8",
  );
  const pinned = compose.match(/^\s*image:\s*(postgres:\S+)/m)?.[1];
  if (!pinned) throw new Error("docker-compose.yml pins no postgres image");
  return pinned;
}

function schemaExtrasSql(): string {
  return readFileSync(
    new URL("../../../../packages/db/sql/schema-extras.sql", import.meta.url),
    "utf8",
  );
}

let startedContainer: string | null = null;

function tryExec(cmd: string) {
  try {
    execSync(cmd, { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function pgEnvFromUrl(rawUrl: string): Record<string, string> {
  const u = new URL(rawUrl);
  return {
    PGHOST: u.hostname,
    PGPORT: u.port || "5432",
    PGUSER: decodeURIComponent(u.username || "postgres"),
    PGPASSWORD: decodeURIComponent(u.password || ""),
  };
}

export async function setup({ provide }: GlobalSetupContext) {
  let baseUrl: string;

  const externalUrl = process.env.TEST_DATABASE_URL;

  if (!externalUrl) {
    execSync(
      `docker run -d --name ${CONTAINER} -e POSTGRES_PASSWORD=test -e POSTGRES_DB=postgres -p 0:5432 ${postgresImage()} -c max_locks_per_transaction=256 -c max_connections=400`,
      { stdio: "ignore" },
    );
    startedContainer = CONTAINER;

    const mapped = execSync(`docker port ${CONTAINER} 5432`).toString().trim();
    const port = mapped.split(":").pop();
    if (!port)
      throw new Error(`could not resolve mapped port from "${mapped}"`);

    let ready = false;
    for (let i = 0; i < 60; i += 1) {
      if (tryExec(`docker exec ${CONTAINER} pg_isready -U postgres`)) {
        ready = true;
        break;
      }
      await sleep(1000);
    }
    if (!ready) throw new Error("integration Postgres did not become ready");

    await sleep(3000);
    ready = false;
    for (let i = 0; i < 30; i += 1) {
      if (tryExec(`docker exec ${CONTAINER} pg_isready -U postgres`)) {
        ready = true;
        break;
      }
      await sleep(1000);
    }
    if (!ready)
      throw new Error("integration Postgres restart did not complete");

    baseUrl = `postgres://postgres:test@127.0.0.1:${port}`;
  } else {
    const parsed = new URL(externalUrl);
    parsed.pathname = "";
    baseUrl = parsed.toString().replace(/\/$/, "");
  }

  const templateUrl = `${baseUrl}/${TEMPLATE_DB}`;

  assertEphemeralTestDb(templateUrl);

  const pgEnv = { ...process.env, ...pgEnvFromUrl(baseUrl) };
  execSync(`psql -d postgres -c "CREATE DATABASE ${TEMPLATE_DB}"`, {
    env: pgEnv,
    stdio: "ignore",
  });

  execSync("pnpm exec drizzle-kit push --force", {
    cwd: dbDir,
    env: { ...process.env, DATABASE_URL: templateUrl },
    stdio: "inherit",
  });

  execSync(`psql -v ON_ERROR_STOP=1 -d ${TEMPLATE_DB}`, {
    env: {
      ...pgEnv,
      PGDATABASE: TEMPLATE_DB,
      PGOPTIONS: "-c client_min_messages=warning",
    },
    input: schemaExtrasSql(),
    stdio: ["pipe", "ignore", "inherit"],
  });

  provide("testDbBaseUrl", baseUrl);
  provide("testDbTemplate", TEMPLATE_DB);
}

export async function teardown() {
  if (startedContainer) tryExec(`docker rm -f ${startedContainer}`);
}

declare module "vitest" {
  interface ProvidedContext {
    testDbBaseUrl: string;
    testDbTemplate: string;
  }
}
