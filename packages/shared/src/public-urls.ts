import { DEFAULT_APP_URL } from "@calibra-facil/config/origin-defaults";

export type PublicUrlEnv = Record<string, string | undefined>;

const ENV_NAMES = [
  "APP_URL",
  "WEB_URL",
  "PORTAL_APP_URL",
  "PORTAL_URL",
  "VERIFY_URL",
] as const;

function processEnv(): PublicUrlEnv {
  const proc: unknown = Reflect.get(globalThis, "process");
  const env: unknown =
    typeof proc === "object" && proc !== null
      ? Reflect.get(proc, "env")
      : undefined;
  const result: PublicUrlEnv = {};
  if (typeof env !== "object" || env === null) return result;
  for (const name of ENV_NAMES) {
    const value: unknown = Reflect.get(env, name);
    if (typeof value === "string") result[name] = value;
  }
  return result;
}

export function trimTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47) end -= 1;
  return value.slice(0, end);
}

function baseUrl(value: string | undefined, fallback: string): string {
  const trimmed = value?.trim();
  return trimTrailingSlashes(trimmed ? trimmed : fallback);
}

export function appBaseUrl(env: PublicUrlEnv = processEnv()): string {
  return baseUrl(env.APP_URL?.trim() || env.WEB_URL, DEFAULT_APP_URL);
}

export function portalBaseUrl(env: PublicUrlEnv = processEnv()): string {
  return baseUrl(env.PORTAL_APP_URL ?? env.PORTAL_URL, "http://localhost:5174");
}

export function verifyBaseUrl(env: PublicUrlEnv = processEnv()): string {
  return baseUrl(env.VERIFY_URL, portalBaseUrl(env));
}

export function certificateVerificationUrl(
  verificationToken: string,
  env: PublicUrlEnv = processEnv(),
): string {
  return `${verifyBaseUrl(env)}/v/${verificationToken}`;
}

const STORED_OBJECT_URL_BASE = "https://storage.invalid";

export function storedObjectUrl(key: string): string {
  return `${STORED_OBJECT_URL_BASE}/${key.replace(/^\/+/, "")}`;
}
