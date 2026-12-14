import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
import type { GlobalSetupContext } from "vitest/node";
import { assertEphemeralTestDb } from "./guard";

const CONTAINER = `cf-worker-int-pg-${process.pid}`;
const dbDir = fileURLToPath(
  new URL("../../../../packages/db", import.meta.url),
);

let startedContainer: string | null = null;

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

function tryExec(cmd: string) {
  try {
    execSync(cmd, { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

export async function setup({ provide }: GlobalSetupContext) {
  let url = process.env.TEST_DATABASE_URL;

  if (!url) {
    execSync(
      `docker run -d --name ${CONTAINER} -e POSTGRES_PASSWORD=test -e POSTGRES_DB=calibra -p 0:5432 ${postgresImage()}`,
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

    url = `postgres://postgres:test@127.0.0.1:${port}/calibra`;
  }

  assertEphemeralTestDb(url);

  execSync("pnpm exec drizzle-kit push --force", {
    cwd: dbDir,
    env: { ...process.env, DATABASE_URL: url },
    stdio: "inherit",
  });

  const extras = readFileSync(
    new URL("../../../../packages/db/sql/schema-extras.sql", import.meta.url),
    "utf8",
  );
  execSync(`psql -v ON_ERROR_STOP=1 "${url}"`, {
    input: extras,
    stdio: ["pipe", "ignore", "inherit"],
  });

  provide("testDatabaseUrl", url);
}

export async function teardown() {
  if (startedContainer) tryExec(`docker rm -f ${startedContainer}`);
}

declare module "vitest" {
  interface ProvidedContext {
    testDatabaseUrl: string;
  }
}
