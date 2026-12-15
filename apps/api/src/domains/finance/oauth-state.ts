import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const OAUTH_STATE_TTL_MS = 10 * 60_000;

type OAuthStatePurpose = "accounting" | "conta-azul";

export type BoundOAuthState = {
  organizationId: string;
  userId: string;
  issuedAt: number;
  nonce: string;
};

type MasterKeyEnv = { INTEGRATIONS_MASTER_KEY?: string };

function stateKey(purpose: OAuthStatePurpose, env: MasterKeyEnv): string {
  const key = env.INTEGRATIONS_MASTER_KEY?.trim();
  if (!key) throw new Error("INTEGRATIONS_MASTER_KEY não configurada");
  return `${purpose}-oauth-state:${key}`;
}

function sign(payload: string, purpose: OAuthStatePurpose, env: MasterKeyEnv) {
  return createHmac("sha256", stateKey(purpose, env)).update(payload).digest();
}

function sameBytes(left: Buffer, right: Buffer): boolean {
  return left.length === right.length && timingSafeEqual(left, right);
}

export function signOAuthState<T extends BoundOAuthState>(
  purpose: OAuthStatePurpose,
  input: Omit<T, "issuedAt" | "nonce">,
  env: MasterKeyEnv,
  now: Date = new Date(),
): { state: string; nonce: string } {
  const nonce = randomBytes(32).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({ ...input, issuedAt: now.getTime(), nonce }),
  ).toString("base64url");
  return {
    state: `${payload}.${sign(payload, purpose, env).toString("base64url")}`,
    nonce,
  };
}

export function readSignedOAuthState<T extends BoundOAuthState>(
  raw: string,
  purpose: OAuthStatePurpose,
  env: MasterKeyEnv,
  isState: (value: unknown) => value is T,
  now: Date = new Date(),
): T | null {
  const [payload, signature, extra] = raw.split(".");
  if (!payload || !signature || extra !== undefined) return null;
  if (
    !sameBytes(Buffer.from(signature, "base64url"), sign(payload, purpose, env))
  ) {
    return null;
  }
  let decoded: unknown;
  try {
    decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!isState(decoded)) return null;
  const age = now.getTime() - decoded.issuedAt;
  return age < 0 || age > OAUTH_STATE_TTL_MS ? null : decoded;
}

export type OAuthNonceCookieOptions = {
  path: string;
  httpOnly: true;
  secure: boolean;
  sameSite: "Lax";
  maxAge: number;
};

export function oauthNonceCookieOptionsFor(
  redirectUri: string,
  apiBase: string,
): OAuthNonceCookieOptions {
  return {
    path: new URL(redirectUri).pathname,
    httpOnly: true,
    secure: apiBase.startsWith("https:"),
    sameSite: "Lax",
    maxAge: OAUTH_STATE_TTL_MS / 1000,
  };
}

export function oauthCallbackBound(
  state: BoundOAuthState,
  cookieNonce: string | null,
  session: {
    user: { id: string };
    session: { activeOrganizationId?: string | null };
  } | null,
): boolean {
  return (
    cookieNonce !== null &&
    sameBytes(Buffer.from(cookieNonce), Buffer.from(state.nonce)) &&
    session !== null &&
    session.user.id === state.userId &&
    session.session.activeOrganizationId === state.organizationId
  );
}
