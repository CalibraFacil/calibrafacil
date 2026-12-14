import { rawEnv, readOriginsConfig } from "@calibra-facil/config";
import type { Hono } from "hono";
import { cors } from "hono/cors";
import type { Env } from "./env";

function originOf(value: string | undefined): string | null {
  if (!value?.trim()) return null;
  try {
    return new URL(value.trim()).origin;
  } catch {
    return null;
  }
}

const ORIGIN_SETTINGS = [
  "APP_URL",
  "PORTAL_APP_URL",
  "SITE_URL",
  "API_URL",
  "VERIFY_URL",
  "CORS_ALLOWED_ORIGINS",
] as const;

type ConfiguredOrigins = { credentialed: Set<string>; anonymous: Set<string> };

function configuredAllowedOrigins(env?: Env): ConfiguredOrigins {
  const processEnv = rawEnv();
  const source: Record<string, string | undefined> = {};
  for (const name of ORIGIN_SETTINGS) {
    const fromBindings = env ? Reflect.get(env, name) : undefined;
    source[name] =
      typeof fromBindings === "string" ? fromBindings : processEnv[name];
  }

  let origins: ReturnType<typeof readOriginsConfig> | null = null;
  try {
    origins = readOriginsConfig(source);
  } catch {}
  if (!origins) {
    return {
      credentialed: new Set(["app://calibra-facil"]),
      anonymous: new Set(),
    };
  }

  const extra = origins.corsAllowedOrigins
    .map((entry) => originOf(entry))
    .filter((origin): origin is string => origin !== null);

  const credentialed = new Set(
    [
      "app://calibra-facil",
      originOf(origins.appUrl),
      originOf(origins.portalAppUrl),
      originOf(origins.apiUrl),
      ...extra,
    ].filter((origin): origin is string => origin !== null),
  );
  const anonymous = new Set(
    [originOf(origins.siteUrl), originOf(origins.verifyUrl)].filter(
      (origin): origin is string =>
        origin !== null && !credentialed.has(origin),
    ),
  );
  return { credentialed, anonymous };
}

function isPrivateDevOrigin(origin: string, nodeEnv?: string): boolean {
  if ((nodeEnv ?? "production") !== "development") return false;

  try {
    const url = new URL(origin);
    const hostname = url.hostname.toLowerCase();
    const port = url.port;
    const parts = hostname.split(".").map((part) => Number(part));
    const [first = -1, second = -1] = parts;
    const isIpv4 =
      parts.length === 4 && parts.every((part) => part >= 0 && part <= 255);
    const isPrivateIpv4 =
      isIpv4 &&
      (first === 10 ||
        first === 127 ||
        (first === 172 && second >= 16 && second <= 31) ||
        (first === 192 && second === 168));

    return (
      url.protocol === "http:" &&
      (hostname === "localhost" || isPrivateIpv4) &&
      (port === "5173" || port === "5174" || port === "5175")
    );
  } catch {
    return false;
  }
}

export async function getCorsOrigin(origin?: string, env?: Env) {
  if (!origin) return undefined;
  if (configuredAllowedOrigins(env).credentialed.has(origin)) return origin;
  if (isPrivateDevOrigin(origin, env?.NODE_ENV)) return origin;
  return undefined;
}

function getAnonymousCorsOrigin(origin: string, env?: Env) {
  return configuredAllowedOrigins(env).anonymous.has(origin)
    ? origin
    : undefined;
}

export function applyCors(app: Hono<{ Bindings: Env }>) {
  const corsOptions = {
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization", "x-active-unit-id"],
  };
  const credentialedCors = cors({
    ...corsOptions,
    origin: (origin, c) => getCorsOrigin(origin, c.env),
    credentials: true,
  });
  const anonymousCors = cors({
    ...corsOptions,
    origin: (origin, c) => getAnonymousCorsOrigin(origin, c.env),
  });
  app.use("*", async (c, next) => {
    const origin = c.req.header("Origin");
    if (origin && getAnonymousCorsOrigin(origin, c.env)) {
      return anonymousCors(c, next);
    }
    return credentialedCors(c, next);
  });
}
