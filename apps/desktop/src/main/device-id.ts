import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const FILE_NAME = "device-id";
const PATTERN = /^dev_[0-9a-f-]{36}$/;

export function installDeviceId(userDataDir: string): string {
  const file = path.join(userDataDir, FILE_NAME);
  try {
    const stored = readFileSync(file, "utf8").trim();
    if (PATTERN.test(stored)) return stored;
  } catch {}
  const id = `dev_${randomUUID()}`;
  mkdirSync(userDataDir, { recursive: true });
  writeFileSync(file, `${id}\n`, { mode: 0o600 });
  return id;
}
