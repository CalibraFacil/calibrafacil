import { createHmac, randomBytes } from "node:crypto";
import { systemDb as ownerDb } from "@calibra-facil/db";
import { resolvePortalAuthSecret } from "@calibra-facil/auth";
import { portalSession, session } from "@calibra-facil/db/schema";
import { inArray } from "drizzle-orm";

import { createApiApp } from "../../app";
import type { MethodEngine } from "../../lib/method-engine";
import { portalBaseUrl } from "@calibra-facil/shared/public-urls";
import { isRecord } from "@calibra-facil/shared/record";
import { BRAZIL_LAB, type Actor, type DemoLab } from "./labs";

export type { Actor } from "./labs";

export const LAB_ID = BRAZIL_LAB.id;

export const DEMO_ACTORS: Record<Actor, { userId: string }> = {
  owner: { userId: BRAZIL_LAB.people.owner.userId },
  reviewer: { userId: BRAZIL_LAB.people.reviewer.userId },
  technician: { userId: BRAZIL_LAB.people.technician.userId },
};

type ApiResult = {
  status: number;
  ok: boolean;
  body: unknown;
};

class SeedApiError extends Error {
  readonly status: number;
  readonly body: unknown;
  constructor(method: string, path: string, result: ApiResult) {
    super(
      `${method} ${path} -> ${result.status} ${JSON.stringify(result.body).slice(0, 600)}`,
    );
    this.name = "SeedApiError";
    this.status = result.status;
    this.body = result.body;
  }
}

function labSecret(): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not set");
  return secret;
}

function signedCookie(prefix: string, token: string, secret: string): string {
  const signature = createHmac("sha256", secret).update(token).digest("base64");
  return `${prefix}.session_token=${encodeURIComponent(`${token}.${signature}`)}`;
}

function runtimeEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (typeof value === "string") env[key] = value;
  }
  return env;
}

export type SeedApi = {
  request(
    actor: Actor,
    method: string,
    path: string,
    body?: unknown,
  ): Promise<ApiResult>;
  call(
    actor: Actor,
    method: string,
    path: string,
    body?: unknown,
  ): Promise<unknown>;
  portalCall(
    portal: { userId: string; accessId: number },
    method: string,
    path: string,
    body?: unknown,
  ): Promise<unknown>;
  upload(
    actor: Actor,
    path: string,
    form: FormData,
    method?: string,
  ): Promise<unknown>;
  close(): Promise<void>;
};

async function parseBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (text.length === 0) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export async function createSeedApi(
  methodEngine: MethodEngine,
  lab: DemoLab = BRAZIL_LAB,
): Promise<SeedApi> {
  const app = createApiApp({ methodEngine });
  const env = runtimeEnv();
  const cookies = new Map<Actor, string>();
  const tokens: string[] = [];

  for (const [actor, { userId }] of Object.entries(lab.people)) {
    const token = randomBytes(24).toString("base64url");
    const now = new Date();
    await ownerDb.insert(session).values({
      id: randomBytes(12).toString("hex"),
      token,
      userId,
      activeOrganizationId: lab.id,
      expiresAt: new Date(now.getTime() + 6 * 3600_000),
      createdAt: now,
      updatedAt: now,
    });
    tokens.push(token);
    if (actor === "owner" || actor === "reviewer" || actor === "technician") {
      cookies.set(actor, signedCookie("lab", token, labSecret()));
    }
  }

  const portalCookies = new Map<string, string>();
  const portalTokens: string[] = [];
  const portalCookie = async (userId: string, accessId: number) => {
    const key = `${userId}@${accessId}`;
    const known = portalCookies.get(key);
    if (known) return known;
    const token = randomBytes(24).toString("base64url");
    const now = new Date();
    await ownerDb.insert(portalSession).values({
      id: randomBytes(12).toString("hex"),
      token,
      userId,
      activeAccessId: accessId,
      expiresAt: new Date(now.getTime() + 6 * 3600_000),
      createdAt: now,
      updatedAt: now,
    });
    portalTokens.push(token);
    const cookie = signedCookie("portal", token, resolvePortalAuthSecret());
    portalCookies.set(key, cookie);
    return cookie;
  };

  const send = async (
    actor: Actor | { cookie: string },
    method: string,
    path: string,
    body: BodyInit | undefined,
    contentType: string | undefined,
  ): Promise<ApiResult> => {
    const cookie =
      typeof actor === "string" ? cookies.get(actor) : actor.cookie;
    if (!cookie) throw new Error(`No session for ${String(actor)}`);
    const headers: Record<string, string> = {
      cookie,
      origin:
        typeof actor === "string"
          ? (process.env.APP_URL ?? "http://localhost:5173")
          : portalBaseUrl(),
    };
    if (contentType) headers["content-type"] = contentType;
    const response = await app.request(path, { method, headers, body }, env);
    return {
      status: response.status,
      ok: response.status >= 200 && response.status < 300,
      body: await parseBody(response),
    };
  };

  const request: SeedApi["request"] = (actor, method, path, body) =>
    send(
      actor,
      method,
      path,
      body === undefined ? undefined : JSON.stringify(body),
      body === undefined ? undefined : "application/json",
    );

  return {
    request,
    async call(actor, method, path, body) {
      const result = await request(actor, method, path, body);
      if (!result.ok) throw new SeedApiError(method, path, result);
      return result.body;
    },
    async portalCall(portal, method, path, body) {
      const cookie = await portalCookie(portal.userId, portal.accessId);
      const result = await send(
        { cookie },
        method,
        path,
        body === undefined ? undefined : JSON.stringify(body),
        body === undefined ? undefined : "application/json",
      );
      if (!result.ok) throw new SeedApiError(method, path, result);
      return result.body;
    },
    async upload(actor, path, form, method = "POST") {
      const result = await send(actor, method, path, form, undefined);
      if (!result.ok) throw new SeedApiError(method, path, result);
      return result.body;
    },
    async close() {
      if (tokens.length > 0) {
        await ownerDb.delete(session).where(inArray(session.token, tokens));
      }
      if (portalTokens.length > 0) {
        await ownerDb
          .delete(portalSession)
          .where(inArray(portalSession.token, portalTokens));
      }
    },
  };
}

export function recordOf(
  value: unknown,
  what: string,
): Record<string, unknown> {
  if (!isRecord(value)) throw new Error(`${what}: expected an object`);
  return value;
}

export function numberField(value: unknown, key: string): number {
  const field = recordOf(value, key)[key];
  if (typeof field !== "number") {
    throw new Error(
      `Expected numeric "${key}" in ${JSON.stringify(value).slice(0, 200)}`,
    );
  }
  return field;
}

export function stringField(value: unknown, key: string): string {
  const field = recordOf(value, key)[key];
  if (typeof field !== "string") {
    throw new Error(
      `Expected string "${key}" in ${JSON.stringify(value).slice(0, 200)}`,
    );
  }
  return field;
}
