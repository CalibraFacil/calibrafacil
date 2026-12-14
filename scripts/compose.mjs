import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { composePorts } from "./compose-ports.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function readValue(file, key) {
  const target = path.join(root, file);
  if (!existsSync(target)) return undefined;
  const match = readFileSync(target, "utf8").match(
    new RegExp(`^${key}=(.*)$`, "m"),
  );
  return match?.[1].trim().replace(/^["']|["']$/g, "") || undefined;
}

const ports = composePorts({
  ownerUrl:
    readValue("apps/api/.env", "DATABASE_OWNER_URL") ??
    readValue("packages/db/.env", "DATABASE_URL"),
  r2Endpoint: readValue("apps/api/.env", "R2_ENDPOINT"),
  environment: process.env,
});

const result = spawnSync("docker", ["compose", ...process.argv.slice(2)], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, ...ports },
  shell: process.platform === "win32",
});
process.exit(result.status ?? 1);
