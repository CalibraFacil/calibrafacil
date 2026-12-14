import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { AsyncLocalStorage } from "node:async_hooks";
import { randomBytes } from "node:crypto";
import { getDb, getSystemDb } from "@calibra-facil/db";
import * as schema from "@calibra-facil/db/schema";
import {
  and,
  asc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  ne,
  sql,
} from "drizzle-orm";
import { organization } from "better-auth/plugins";
import { emailOTP } from "better-auth/plugins/email-otp";
import { magicLink } from "better-auth/plugins/magic-link";
import { passkey } from "@better-auth/passkey";
import { sso } from "@better-auth/sso";
import {
  isPlatformEmailConfigured,
  sanitizeMailHeader,
} from "@calibra-facil/email-sender";
import { resolveLabEmailSender } from "@calibra-facil/lab-email-domain";
import type {} from "@simplewebauthn/server";
import type { EmailBrand } from "@calibra-facil/email";
import {
  createLabEmailBrand,
  deliverLabAccountSetupEmail,
  deliverLabMagicLinkEmail,
  deliverLabOtpEmail,
  deliverOrganizationInvitationEmail,
  deliverPortalInvitationEmail,
  deliverPortalMagicLinkEmail,
  emailNotConfiguredError,
} from "./auth-emails";
import {
  environmentFingerprint,
  getRequiredEnv,
  readEnv,
  readEnvList,
} from "./auth-env";
import { PORTAL_ACCESS_ROLES, ac, roles } from "./access";
import { membershipHooks } from "./membership-hooks";

export { MEMBERSHIP_ERRORS } from "./membership-hooks";
import {
  ssoConfinementPlugin,
  ssoOrganizationForSessionContext,
} from "./sso-confinement";

export {
  SSO_SESSION_CONFINED,
  sessionSsoOrganizationId,
} from "./sso-confinement";
import {
  closeLabAccountSetupEnrollment,
  closeLabAccountSetupEnrollmentsForUser,
  hasActiveLabMembership,
  hasPendingLabInvitation,
  hasValidLabSetupTokenForEmail,
  normalizeLabAccessEmail,
  validateLabAccountSetupToken,
} from "./lab-access";
import { toRecord } from "@calibra-facil/shared/record";
import {
  configuredAppUrl,
  organizationInvitationLink,
  resolveWebBaseUrl,
} from "./app-url";
import { log } from "./log";
import {
  CLIENT_ADDRESS_HEADER,
  SURFACE_STORES,
  hashMagicLinkToken,
  type AuthSurface,
} from "./auth-surfaces";
import {
  buildPortalMagicLinkEmailUrl,
  choosePortalOrigin,
  customPortalBaseUrl,
  defaultPortalBaseUrl,
  portalCallbackPath,
  portalInvitationCallbackPath,
} from "./portal-links";

let devFallbackAuthSecret: string | null = null;

async function hashMagicLinkTokenAsync(token: string): Promise<string> {
  return hashMagicLinkToken(token);
}

function originOf(value: string | undefined): string | null {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

function resolveApiBaseUrl(fallback: string): string {
  return readEnv("API_URL") ?? fallback;
}

function isLocalDevelopmentUrl(value: string | undefined): boolean {
  if (!value) return false;

  try {
    const { hostname } = new URL(value);
    return hostname === "localhost" || isPrivateIpv4(hostname.toLowerCase());
  } catch {
    return false;
  }
}

function isProductionLikeUrl(value: string | undefined): boolean {
  if (!value) return false;

  try {
    const { protocol, hostname } = new URL(value);
    return protocol === "https:" && !isLocalDevelopmentUrl(value)
      ? !hostname.endsWith(".local")
      : false;
  } catch {
    return false;
  }
}

function isProductionRuntime(): boolean {
  const runtimeEnv = readEnv("NODE_ENV") ?? readEnv("APP_ENV");

  if (runtimeEnv === "development" || runtimeEnv === "test") {
    return false;
  }
  if (runtimeEnv === "production") {
    return true;
  }

  const configuredUrls = [readEnv("API_URL"), configuredAppUrl()];

  if (configuredUrls.some(isLocalDevelopmentUrl)) {
    return false;
  }

  if (configuredUrls.some(isProductionLikeUrl)) {
    return true;
  }

  if (runtimeEnv) {
    return runtimeEnv !== "development" && runtimeEnv !== "test";
  }

  return false;
}

function createBaseUrlConfig(isProduction: boolean):
  | string
  | {
      allowedHosts: string[];
      fallback?: string;
      protocol?: "http" | "https" | "auto";
    } {
  if (isProduction) {
    return getRequiredEnv("API_URL");
  }

  return {
    allowedHosts: [
      "localhost:*",
      "127.0.0.1:*",
      ...readEnvList("AUTH_DEV_ALLOWED_HOSTS"),
    ],
    fallback: resolveApiBaseUrl("http://localhost:3000"),
    protocol: "auto",
  };
}

function getCrossSubDomainCookieDomain(): string | null {
  return readEnv("AUTH_COOKIE_DOMAIN") ?? null;
}

function shouldUseCrossSubDomainCookies(
  isProduction: boolean,
  apiUrl: string | undefined,
  cookieDomain: string | null,
) {
  if (!cookieDomain || !apiUrl) return false;
  if (isProduction) return true;

  try {
    const url = new URL(apiUrl);
    const domain = cookieDomain.replace(/^\./, "").toLowerCase();
    const hostname = url.hostname.toLowerCase();
    return (
      url.protocol === "https:" &&
      (hostname === domain || hostname.endsWith(`.${domain}`))
    );
  } catch {
    return false;
  }
}

function getDevFallbackAuthSecret(): string {
  if (devFallbackAuthSecret) {
    return devFallbackAuthSecret;
  }

  devFallbackAuthSecret = randomBytes(32).toString("base64");
  return devFallbackAuthSecret;
}

function allowsDevFallbackAuthSecret(isProduction: boolean): boolean {
  if (isProduction) {
    return false;
  }

  const runtimeEnv = readEnv("NODE_ENV") ?? readEnv("APP_ENV");
  const configuredUrls = [readEnv("API_URL"), configuredAppUrl()].filter(
    Boolean,
  );

  return (
    runtimeEnv === "development" ||
    runtimeEnv === "test" ||
    configuredUrls.length === 0 ||
    configuredUrls.some(isLocalDevelopmentUrl)
  );
}

function resolveAuthSecret(isProduction: boolean): string {
  const configuredSecret = readEnv("BETTER_AUTH_SECRET");

  if (configuredSecret && configuredSecret.length >= 32) {
    return configuredSecret;
  }

  if (!allowsDevFallbackAuthSecret(isProduction)) {
    if (!configuredSecret) {
      throw new Error("BETTER_AUTH_SECRET environment variable is required");
    }
    throw new Error(
      "BETTER_AUTH_SECRET must be at least 32 characters long outside local development",
    );
  }

  if (configuredSecret && configuredSecret.length < 32) {
    log.warn(
      "BETTER_AUTH_SECRET is shorter than 32 chars in development; using a secure in-memory fallback secret",
    );
  }

  return getDevFallbackAuthSecret();
}

const DEV_TRUSTED_ORIGINS = [
  "app://calibra-facil",
  "http://localhost:5173",
  "http://localhost:5174",
  "http://localhost:5175",
  "https://localhost:5173",
  "https://localhost:5174",
  "https://localhost:5175",
];

function getConfiguredTrustedOrigins(): string[] {
  return [
    originOf(configuredAppUrl()),
    originOf(readEnv("PORTAL_APP_URL")),
    originOf(defaultPortalBaseUrl()),
    ...readEnvList("AUTH_TRUSTED_ORIGINS").map((entry) => originOf(entry)),
  ].filter((origin): origin is string => origin !== null);
}

export type { AuthSurface } from "./auth-surfaces";

function isIpv4Address(hostname: string): boolean {
  const parts = hostname.split(".");

  if (parts.length !== 4) {
    return false;
  }

  return parts.every((part) => {
    if (!/^\d+$/.test(part)) {
      return false;
    }

    const value = Number(part);
    return value >= 0 && value <= 255;
  });
}

function isPrivateIpv4(hostname: string): boolean {
  if (!isIpv4Address(hostname)) return false;

  const [first = -1, second = -1] = hostname
    .split(".")
    .map((segment) => Number(segment));

  return (
    first === 10 ||
    first === 127 ||
    first === 0 ||
    (first === 169 && second === 254) ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168)
  );
}

function normalizeDynamicTrustedOrigin(
  candidate: string | null,
  isProduction: boolean,
): string | null {
  if (!candidate) return null;

  try {
    const url = new URL(candidate);
    const hostname = url.hostname.toLowerCase();

    if (
      url.protocol !== "https:" &&
      (isProduction || url.protocol !== "http:")
    ) {
      return null;
    }

    if (isProduction) {
      if (
        hostname === "localhost" ||
        hostname.endsWith(".local") ||
        isPrivateIpv4(hostname)
      ) {
        return null;
      }
    }

    return url.origin;
  } catch {
    return null;
  }
}

export function createTrustedOrigins(
  isProduction: boolean,
  surface: AuthSurface,
  extraTrustedOrigins: readonly string[] = [],
): (request?: Request) => Promise<string[]> {
  const baseOrigins = [
    ...(isProduction ? ["app://calibra-facil"] : DEV_TRUSTED_ORIGINS),
    ...getConfiguredTrustedOrigins(),
    ...extraTrustedOrigins
      .map((origin) => normalizeDynamicTrustedOrigin(origin, isProduction))
      .filter((origin): origin is string => origin !== null),
  ];

  return async (request?: Request) => {
    const origins = new Set(baseOrigins);
    const requestUrl = request ? new URL(request.url) : null;
    const requestOrigin = normalizeDynamicTrustedOrigin(
      request?.headers.get("origin") ?? null,
      isProduction,
    );

    if (
      requestOrigin &&
      ((!isProduction && isPrivateDevWebOrigin(requestOrigin)) ||
        (surface === "portal" &&
          (await isActivePortalCustomOrigin(requestOrigin))))
    ) {
      origins.add(requestOrigin);
    }

    for (const callbackParam of [
      "callbackURL",
      "newUserCallbackURL",
      "errorCallbackURL",
    ]) {
      const callbackOrigin = normalizeDynamicTrustedOrigin(
        requestUrl?.searchParams.get(callbackParam) ?? null,
        isProduction,
      );

      if (
        callbackOrigin &&
        surface === "portal" &&
        (await isActivePortalCustomOrigin(callbackOrigin))
      ) {
        origins.add(callbackOrigin);
      }
    }

    return [...origins];
  };
}

function isPrivateDevWebOrigin(origin: string): boolean {
  try {
    const url = new URL(origin);
    return (
      url.protocol === "http:" &&
      (url.hostname === "localhost" || isPrivateIpv4(url.hostname)) &&
      (url.port === "5173" || url.port === "5174" || url.port === "5175")
    );
  } catch {
    return false;
  }
}

async function isActivePortalCustomOrigin(origin: string): Promise<boolean> {
  try {
    const url = new URL(origin);
    const record = await getSystemDb().query.organizationCustomDomain.findFirst(
      {
        where: and(
          eq(
            schema.organizationCustomDomain.hostname,
            url.hostname.toLowerCase(),
          ),
          eq(schema.organizationCustomDomain.isActive, true),
        ),
      },
    );

    return Boolean(record?.organizationId && record.verifiedAt);
  } catch {
    return false;
  }
}

function readCallbackUrlFromMagicLinkContext(ctx: unknown): string | null {
  if (!ctx || typeof ctx !== "object" || !("body" in ctx)) return null;

  const body = toRecord(toRecord(ctx).body);
  const callbackURL = body?.callbackURL;

  return typeof callbackURL === "string" ? callbackURL : null;
}

function readInvitationIdFromCallbackUrl(
  callbackURL: string | null,
): string | null {
  if (!callbackURL) return null;

  try {
    const url = new URL(callbackURL);
    const token = url.searchParams.get("token")?.trim();

    if (url.pathname !== "/accept-invite" || !token) {
      return null;
    }

    return token;
  } catch {
    return null;
  }
}

async function findPendingPortalInvitation(
  email: string,
  invitationId?: string | null,
) {
  const conditions = [
    eq(schema.invitation.email, email),
    eq(schema.invitation.status, "pending"),
    gt(schema.invitation.expiresAt, new Date()),
    eq(schema.organization.type, "CLIENT"),
  ];

  if (invitationId) {
    conditions.push(eq(schema.invitation.id, invitationId));
  }

  const [pendingInvitation] = await getSystemDb()
    .select({
      id: schema.invitation.id,
      email: schema.invitation.email,
      role: schema.invitation.role,
      organizationId: schema.organization.id,
      organizationName: schema.organization.name,
    })
    .from(schema.invitation)
    .innerJoin(
      schema.organization,
      eq(schema.invitation.organizationId, schema.organization.id),
    )
    .where(and(...conditions))
    .limit(1);

  return pendingInvitation ?? null;
}

async function findLabBrandForClientOrganization(
  clientOrganizationId: string,
): Promise<EmailBrand | undefined> {
  const [customerData] = await getSystemDb()
    .select({ labOrganizationId: schema.customer.labOrganizationId })
    .from(schema.customer)
    .where(eq(schema.customer.authOrganizationId, clientOrganizationId))
    .limit(1);

  if (!customerData?.labOrganizationId) return undefined;

  const [labOrganization] = await getDb()
    .select({
      name: schema.organization.name,
      logo: schema.organization.logo,
      cnpj: schema.organization.cnpj,
      accreditationNumber: schema.organization.accreditationNumber,
      accreditationBodyCode: schema.organization.accreditationBodyCode,
      accreditationBody: schema.organization.accreditationBody,
      street: schema.organization.street,
      number: schema.organization.number,
      complement: schema.organization.complement,
      neighbourhood: schema.organization.neighbourhood,
      city: schema.organization.city,
      state: schema.organization.state,
      cep: schema.organization.cep,
      phone: schema.organization.phone,
      email: schema.organization.email,
      website: schema.organization.website,
    })
    .from(schema.organization)
    .where(eq(schema.organization.id, customerData.labOrganizationId))
    .limit(1);

  const brand = labOrganization
    ? createLabEmailBrand(labOrganization)
    : undefined;
  if (!brand) return undefined;

  const sender = await resolveLabEmailSender(customerData.labOrganizationId);
  if (sender) {
    brand.sender = {
      organizationId: sender.organizationId,
      fromAddress: sender.fromAddress,
    };
  }

  return brand;
}

async function hasExistingPortalAccess(email: string): Promise<boolean> {
  const [existingPortalMember] = await getSystemDb()
    .select({ id: schema.member.id })
    .from(schema.member)
    .innerJoin(schema.user, eq(schema.member.userId, schema.user.id))
    .innerJoin(
      schema.organization,
      eq(schema.member.organizationId, schema.organization.id),
    )
    .where(
      and(
        eq(schema.user.email, email),
        eq(schema.organization.type, "CLIENT"),
        inArray(schema.member.role, PORTAL_ACCESS_ROLES),
      ),
    )
    .limit(1);

  return Boolean(existingPortalMember);
}

async function findLabOrganizationIdsForClientOrganizations(
  clientOrganizationIds: readonly string[],
): Promise<string[]> {
  if (clientOrganizationIds.length === 0) return [];

  const db = getSystemDb();
  const [customers, groups] = await Promise.all([
    db
      .select({ labOrganizationId: schema.customer.labOrganizationId })
      .from(schema.customer)
      .where(
        inArray(schema.customer.authOrganizationId, [...clientOrganizationIds]),
      ),
    db
      .select({ labOrganizationId: schema.customerGroup.labOrganizationId })
      .from(schema.customerGroup)
      .where(
        inArray(schema.customerGroup.authOrganizationId, [
          ...clientOrganizationIds,
        ]),
      ),
  ]);

  return [
    ...new Set([...customers, ...groups].map((row) => row.labOrganizationId)),
  ];
}

async function findPortalClientOrganizationIdsForEmail(
  email: string,
): Promise<string[]> {
  const rows = await getSystemDb()
    .select({ organizationId: schema.member.organizationId })
    .from(schema.member)
    .innerJoin(schema.user, eq(schema.member.userId, schema.user.id))
    .innerJoin(
      schema.organization,
      eq(schema.member.organizationId, schema.organization.id),
    )
    .where(
      and(
        eq(schema.user.email, email),
        eq(schema.organization.type, "CLIENT"),
        inArray(schema.member.role, PORTAL_ACCESS_ROLES),
      ),
    );

  return rows.map((row) => row.organizationId);
}

export async function findPortalBaseUrlsForLabs(
  labOrganizationIds: readonly string[],
): Promise<string[]> {
  if (labOrganizationIds.length === 0) return [];

  const domains = await getSystemDb()
    .select({
      organizationId: schema.organizationCustomDomain.organizationId,
      hostname: schema.organizationCustomDomain.hostname,
    })
    .from(schema.organizationCustomDomain)
    .where(
      and(
        inArray(schema.organizationCustomDomain.organizationId, [
          ...labOrganizationIds,
        ]),
        eq(schema.organizationCustomDomain.isActive, true),
        isNotNull(schema.organizationCustomDomain.verifiedAt),
      ),
    );

  const hostnameByLab = new Map(
    domains.map((domain) => [domain.organizationId, domain.hostname]),
  );
  const fallback = defaultPortalBaseUrl();

  return [
    ...new Set(
      labOrganizationIds.map((labOrganizationId) => {
        const hostname = hostnameByLab.get(labOrganizationId);
        return hostname ? customPortalBaseUrl(hostname) : fallback;
      }),
    ),
  ];
}

async function resolvePortalRecipientOrigin(params: {
  email: string;
  invitationOrganizationId: string | null;
  requestedOrigin: string | null;
}): Promise<string> {
  const clientOrganizationIds = params.invitationOrganizationId
    ? [params.invitationOrganizationId]
    : await findPortalClientOrganizationIdsForEmail(params.email);
  const labOrganizationIds = await findLabOrganizationIdsForClientOrganizations(
    clientOrganizationIds,
  );
  const recipientPortalBaseUrls =
    await findPortalBaseUrlsForLabs(labOrganizationIds);

  return choosePortalOrigin({
    recipientPortalBaseUrls,
    requestedOrigin: params.requestedOrigin,
    defaultPortalBaseUrl: defaultPortalBaseUrl(),
  });
}

async function sendPortalMagicLink(
  data: { email: string; url: string; token?: string },
  ctx?: unknown,
) {
  const normalizedEmail = data.email.trim().toLowerCase();
  const callbackURL = readCallbackUrlFromMagicLinkContext(ctx);
  const invitationId = readInvitationIdFromCallbackUrl(callbackURL);
  const pendingInvitation = await findPendingPortalInvitation(
    normalizedEmail,
    invitationId,
  );
  const hasPortalAccess =
    Boolean(pendingInvitation) ||
    (await hasExistingPortalAccess(normalizedEmail));

  if (!hasPortalAccess) {
    log.warn(
      `[Portal Auth] Suppressed magic link for non-portal email: ${normalizedEmail}`,
    );
    return;
  }

  const token = data.token ?? readTokenFromMagicLinkUrl(data.url);
  if (!token) {
    log.error("[Portal Auth] Magic link without a token; nothing sent");
    return;
  }

  const requestedOrigin = originOf(callbackURL ?? undefined);
  const portalOrigin = await resolvePortalRecipientOrigin({
    email: normalizedEmail,
    invitationOrganizationId: pendingInvitation?.organizationId ?? null,
    requestedOrigin,
  });

  if (requestedOrigin && requestedOrigin !== portalOrigin) {
    log.warn(
      `[Portal Auth] Magic link for ${normalizedEmail} points at the recipient's portal, not the requested origin`,
    );
  }

  const callbackPath = pendingInvitation
    ? portalInvitationCallbackPath(pendingInvitation.id)
    : portalCallbackPath(callbackURL, portalOrigin);
  const magicLinkUrl = buildPortalMagicLinkEmailUrl({
    portalOrigin,
    token,
    callbackPath,
  });

  const subject = pendingInvitation
    ? sanitizeMailHeader(`Convite para ${pendingInvitation.organizationName}`)
    : "Acesse o Portal CalibraFácil";

  const labBrand = pendingInvitation
    ? await findLabBrandForClientOrganization(pendingInvitation.organizationId)
    : undefined;
  if (!isPlatformEmailConfigured()) {
    if (isProductionRuntime()) {
      throw emailNotConfiguredError("portal magic links");
    }

    console.info(
      `[Better Auth] Portal magic link suppressed in development email delivery for ${normalizedEmail}`,
    );
    return;
  }

  if (pendingInvitation) {
    await deliverPortalInvitationEmail({
      to: normalizedEmail,
      subject,
      invitation: pendingInvitation,
      labBrand,
      magicLinkUrl,
    });
    return;
  }

  await deliverPortalMagicLinkEmail({
    to: normalizedEmail,
    subject,
    magicLinkUrl,
  });
}

function readTokenFromMagicLinkUrl(url: string): string | null {
  try {
    return new URL(url).searchParams.get("token");
  } catch {
    return null;
  }
}

function readSetupTokenFromMagicLinkContext(ctx: unknown): string | undefined {
  if (!ctx || typeof ctx !== "object" || !("body" in ctx)) return undefined;

  const metadata = toRecord(toRecord(toRecord(ctx).body).metadata);
  const setupToken = metadata.setupToken;

  return typeof setupToken === "string" && setupToken.trim()
    ? setupToken.trim()
    : undefined;
}

async function canSendLabPasswordlessEmail(email: string, setupToken?: string) {
  return (
    (await hasValidLabSetupTokenForEmail(setupToken, email)) ||
    (await hasActiveLabMembership(email)) ||
    (await hasPendingLabInvitation(email))
  );
}

function buildLabMagicLinkAccessUrl(data: {
  url: string;
  token?: string;
}): string {
  if (!data.token) return data.url;

  try {
    const verifyUrl = new URL(data.url);
    const callbackURL = verifyUrl.searchParams.get("callbackURL");
    const confirmUrl = new URL(
      "/magic-link",
      resolveWebBaseUrl(isProductionRuntime()),
    );
    confirmUrl.searchParams.set("token", data.token);
    if (callbackURL) {
      confirmUrl.searchParams.set("callbackURL", callbackURL);
    }
    return confirmUrl.toString();
  } catch {
    return data.url;
  }
}

async function sendLabMagicLink(
  data: { email: string; url: string; token?: string },
  ctx?: unknown,
) {
  const normalizedEmail = normalizeLabAccessEmail(data.email);
  const setupToken = readSetupTokenFromMagicLinkContext(ctx);

  if (!(await canSendLabPasswordlessEmail(normalizedEmail, setupToken))) {
    log.warn(
      `[Lab Auth] Suppressed magic link for non-LAB email: ${normalizedEmail}`,
    );
    return;
  }

  if (!isPlatformEmailConfigured()) {
    if (isProductionRuntime()) {
      throw emailNotConfiguredError("LAB magic links");
    }

    console.info(
      `[Better Auth] LAB magic link suppressed in development email delivery for ${normalizedEmail}`,
    );
    return;
  }

  await deliverLabMagicLinkEmail({
    to: normalizedEmail,
    accessUrl: buildLabMagicLinkAccessUrl(data),
  });
}

async function sendLabVerificationOtp(data: {
  email: string;
  otp: string;
  type: "sign-in" | "email-verification" | "forget-password" | "change-email";
}) {
  const normalizedEmail = normalizeLabAccessEmail(data.email);

  if (
    data.type !== "sign-in" ||
    !(await canSendLabPasswordlessEmail(normalizedEmail))
  ) {
    log.warn(
      `[Lab Auth] Suppressed ${data.type} OTP for non-LAB email: ${normalizedEmail}`,
    );
    return;
  }

  if (!isPlatformEmailConfigured()) {
    if (isProductionRuntime()) {
      throw emailNotConfiguredError("LAB OTP emails");
    }

    console.info(
      `[Better Auth] LAB OTP suppressed in development email delivery for ${normalizedEmail}`,
    );
    return;
  }

  await deliverLabOtpEmail({ to: normalizedEmail, otp: data.otp });
}

export async function sendLabAccountSetupEmail(input: {
  email: string;
  recipientName?: string | null;
  organizationName: string;
  claimUrl: string;
}) {
  const normalizedEmail = normalizeLabAccessEmail(input.email);
  if (!isPlatformEmailConfigured()) {
    if (isProductionRuntime()) {
      throw emailNotConfiguredError("LAB setup links");
    }

    console.info(
      `[Better Auth] LAB account setup link suppressed in development email delivery for ${normalizedEmail}`,
    );
    return;
  }

  await deliverLabAccountSetupEmail({
    to: normalizedEmail,
    recipientName: input.recipientName ?? normalizedEmail,
    organizationName: input.organizationName,
    claimUrl: input.claimUrl,
  });
}

function labDisplayNameFromEmail(email: string) {
  return (
    email
      .split("@")[0]
      ?.replace(/[._-]+/g, " ")
      .trim() || email
  );
}

async function ensureLabInvitationUser(email: string): Promise<void> {
  const normalizedEmail = normalizeLabAccessEmail(email);
  await ensureAuthUser({
    name: labDisplayNameFromEmail(normalizedEmail),
    email: normalizedEmail,
  });
}

async function findUserByNormalizedEmail(email: string) {
  const [existing] = await getSystemDb()
    .select({
      id: schema.user.id,
      name: schema.user.name,
      email: schema.user.email,
    })
    .from(schema.user)
    .where(eq(sql<string>`lower(${schema.user.email})`, email))
    .limit(1);
  return existing ?? null;
}

export type EnsuredAuthUser = {
  created: boolean;
  user: { id: string; name: string; email: string };
};

export async function ensureAuthUser(input: {
  name: string;
  email: string;
}): Promise<EnsuredAuthUser> {
  const email = normalizeLabAccessEmail(input.email);
  const existing = await findUserByNormalizedEmail(email);
  if (existing) return { created: false, user: existing };

  try {
    const context = await createLabAuth().$context;
    const created = await context.internalAdapter.createUser(
      { name: input.name.trim() || email, email, emailVerified: false },
      { method: "platform-provisioning" },
    );
    return {
      created: true,
      user: { id: created.id, name: created.name, email: created.email },
    };
  } catch (error) {
    const reloaded = await findUserByNormalizedEmail(email);
    if (!reloaded) throw error;
    return { created: false, user: reloaded };
  }
}

function formatVigenciaOutput(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  return typeof value === "string" && value ? value : null;
}

export type OrganizationProvisioning = {
  type: "LAB" | "CLIENT";
  cnpj?: string;
  phone?: string;
  email?: string;
  country?: string;
  timeZone?: string;
};

const organizationProvisioning =
  new AsyncLocalStorage<OrganizationProvisioning>();

export function provisionOrganization<T>(
  attributes: OrganizationProvisioning,
  create: () => Promise<T>,
): Promise<T> {
  return organizationProvisioning.run(attributes, create);
}

function createOrganizationPlugin() {
  return organization({
    ac,
    roles,
    defaultMemberRole: "member",
    creatorRole: "owner",
    allowUserToCreateOrganization: false,
    disableOrganizationDeletion: true,
    schema: {
      organization: {
        additionalFields: {
          type: {
            type: "string",
            defaultValue: "LAB",
            input: false,
          },
          cnpj: { type: "string", input: false },
          accreditationNumber: { type: "string", input: false },
          accreditationBodyCode: { type: "string", input: false },
          accreditationBody: { type: "string", input: false },
          accreditationActive: {
            type: "boolean",
            input: false,
            required: false,
            defaultValue: false,
          },
          accreditationValidFrom: {
            type: "string",
            input: false,
            required: false,
            transform: {
              output: formatVigenciaOutput,
            },
          },
          accreditationValidUntil: {
            type: "string",
            input: false,
            required: false,
            transform: {
              output: formatVigenciaOutput,
            },
          },
          permissionariaAuthorizationNumber: {
            type: "string",
            input: false,
            required: false,
          },
          permissionariaAuthorizationState: {
            type: "string",
            input: false,
            required: false,
          },
          street: { type: "string", input: false },
          number: { type: "string", input: false },
          complement: { type: "string", input: false },
          neighbourhood: { type: "string", input: false },
          city: { type: "string", input: false },
          state: { type: "string", input: false },
          cep: { type: "string", input: false },
          phone: { type: "string", input: false },
          email: { type: "string", input: false },
          website: { type: "string", input: false },
          technicalManagerName: { type: "string", input: false },
          technicalManagerTitle: { type: "string", input: false },
          timeZone: {
            type: "string",
            input: false,
            required: false,
            defaultValue: "America/Sao_Paulo",
          },
          country: { type: "string", input: false, required: false },
          countryConfirmed: {
            type: "boolean",
            input: false,
            required: false,
            defaultValue: false,
          },
        },
      },
    },
    organizationHooks: {
      ...membershipHooks,
      afterAddMember: async (data) => {
        if (organizationProvisioning.getStore()) return;
        await membershipHooks.afterAddMember(data);
      },
      beforeCreateOrganization: async ({ user }) => {
        const provisioning = organizationProvisioning.getStore();
        if (!provisioning) {
          throw new APIError("FORBIDDEN", {
            message: "Organizations are provisioned by the platform only",
          });
        }

        if (provisioning.type === "CLIENT") {
          const serviceUserId = process.env.PORTAL_SERVICE_USER_ID?.trim();

          if (!serviceUserId) {
            throw new APIError("BAD_REQUEST", {
              message: "PORTAL_SERVICE_USER_ID não configurado",
            });
          }

          if (!user || user.id !== serviceUserId) {
            throw new APIError("FORBIDDEN", {
              message:
                "CLIENT organizations must be provisioned by the portal service account",
            });
          }
        }

        return {
          data: {
            type: provisioning.type,
            ...(provisioning.cnpj !== undefined
              ? { cnpj: provisioning.cnpj }
              : {}),
            ...(provisioning.phone !== undefined
              ? { phone: provisioning.phone }
              : {}),
            ...(provisioning.email !== undefined
              ? { email: provisioning.email }
              : {}),
            ...(provisioning.country !== undefined
              ? { country: provisioning.country, countryConfirmed: true }
              : {}),
            ...(provisioning.timeZone !== undefined
              ? { timeZone: provisioning.timeZone }
              : {}),
          },
        };
      },
    },
    async sendInvitationEmail(data) {
      try {
        const [org] = await getDb()
          .select({ type: schema.organization.type })
          .from(schema.organization)
          .where(eq(schema.organization.id, data.organization.id))
          .limit(1);
        if (org?.type === "LAB") {
          await ensureLabInvitationUser(data.email);
        }
      } catch (error) {
        log.error(
          "[Lab Auth] Failed to pre-create invited user; sending invitation email anyway",
          { error },
        );
      }

      const inviteLink = organizationInvitationLink(
        data.id,
        isProductionRuntime(),
      );
      if (!isPlatformEmailConfigured()) {
        throw emailNotConfiguredError("organization invitations");
      }
      await deliverOrganizationInvitationEmail({
        to: data.email,
        organizationName: data.organization.name,
        invitedByUsername: data.inviter.user.name,
        invitedByEmail: data.inviter.user.email,
        inviteLink,
        role: data.role,
      });
    },
  });
}

function createSharedConfig(
  surface: AuthSurface,
  extraTrustedOrigins: readonly string[] = [],
) {
  const isProduction = isProductionRuntime();
  const configuredApiUrl = readEnv("API_URL");
  const crossSubDomainCookieDomain = getCrossSubDomainCookieDomain();
  const useCrossSubDomainCookies = shouldUseCrossSubDomainCookies(
    isProduction,
    configuredApiUrl,
    crossSubDomainCookieDomain,
  );
  const useSecureCookies =
    isProduction || configuredApiUrl?.startsWith("https://") === true;
  const authSecret = resolveAuthSecret(isProduction);
  const store = SURFACE_STORES[surface];

  return {
    secret: authSecret,
    database: drizzleAdapter(getSystemDb(), {
      provider: "pg" as const,
      schema,
    }),
    emailAndPassword: {
      enabled: false,
    },
    user: {
      deleteUser: {
        enabled: true,
        beforeDelete: async (deletedUser: {
          id: string;
          name?: string | null;
          email?: string | null;
        }) => {
          await preserveRegulatedRecordsOnUserDeletion(deletedUser);
        },
      },
    },
    trustedOrigins: createTrustedOrigins(
      isProduction,
      surface,
      extraTrustedOrigins,
    ),
    session: {
      modelName: store.sessionModel,
      cookieCache: {
        enabled: true,
        maxAge: 60 * 5,
        version: store.cookieCacheVersion,
      },
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
    },
    verification: {
      modelName: store.verificationModel,
    },
    advanced: {
      crossSubDomainCookies:
        useCrossSubDomainCookies && crossSubDomainCookieDomain
          ? {
              enabled: true,
              domain: crossSubDomainCookieDomain,
            }
          : { enabled: false },
      defaultCookieAttributes: {
        sameSite: "lax" as const,
        secure: useSecureCookies,
      },
      ipAddress: {
        ipAddressHeaders: [CLIENT_ADDRESS_HEADER],
      },
    },
  };
}

type CreatedAuthSessionRecord = {
  id?: string;
  userId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  impersonatedBy?: string | null;
};

export type DeletedUserIdentity = {
  id: string;
  name?: string | null;
  email?: string | null;
};

export async function preserveRegulatedRecordsOnUserDeletion(
  deletedUser: DeletedUserIdentity,
): Promise<void> {
  const db = getSystemDb();
  const now = new Date();
  const reason = "Usuário excluído";
  const identity = {
    userId: deletedUser.id,
    userName: deletedUser.name ?? null,
    userEmail: deletedUser.email ?? null,
  };

  await db.transaction(async (tx) => {
    const competences = await tx
      .select()
      .from(schema.personnelCompetence)
      .where(
        and(
          eq(schema.personnelCompetence.userId, deletedUser.id),
          isNull(schema.personnelCompetence.deletedAt),
        ),
      );
    for (const row of competences) {
      await tx
        .update(schema.personnelCompetence)
        .set({ deletedAt: now })
        .where(eq(schema.personnelCompetence.id, row.id));
      await tx.insert(schema.personnelCompetenceAuditLog).values({
        organizationId: row.organizationId,
        competenceId: row.id,
        action: "delete",
        changes: {
          personnelCompetence: { old: { ...row, ...identity }, new: null },
        },
        performedBy: deletedUser.id,
        reason,
      });
    }

    const trainings = await tx
      .select()
      .from(schema.trainingRecord)
      .where(
        and(
          eq(schema.trainingRecord.userId, deletedUser.id),
          isNull(schema.trainingRecord.deletedAt),
        ),
      );
    for (const row of trainings) {
      await tx
        .update(schema.trainingRecord)
        .set({ deletedAt: now })
        .where(eq(schema.trainingRecord.id, row.id));
      await tx.insert(schema.trainingRecordAuditLog).values({
        organizationId: row.organizationId,
        trainingRecordId: row.id,
        action: "delete",
        changes: {
          trainingRecord: { old: { ...row, ...identity }, new: null },
        },
        performedBy: deletedUser.id,
        reason,
      });
    }

    const signatories = await tx
      .select()
      .from(schema.authorizedSignatory)
      .where(
        and(
          eq(schema.authorizedSignatory.userId, deletedUser.id),
          ne(schema.authorizedSignatory.status, "REVOKED"),
        ),
      );
    for (const row of signatories) {
      await tx
        .update(schema.authorizedSignatory)
        .set({ status: "REVOKED", revokedAt: now })
        .where(eq(schema.authorizedSignatory.id, row.id));
      await tx.insert(schema.authorizedSignatoryAuditLog).values({
        organizationId: row.organizationId,
        signatoryId: row.id,
        action: "revoke",
        changes: {
          authorizedSignatory: { old: { ...row, ...identity }, new: null },
        },
        performedBy: deletedUser.id,
        reason,
      });
    }
  });
}

async function logAuthSessionCreated(
  surface: AuthSurface,
  session: CreatedAuthSessionRecord,
) {
  try {
    await getDb()
      .insert(schema.platformEventLog)
      .values({
        actorUserId: session.impersonatedBy ?? session.userId,
        targetUserId: session.userId,
        action: "auth.session_created",
        entityType: "auth_session",
        entityId: session.id ?? null,
        details: {
          surface,
          ...(session.ipAddress ? { ipAddress: session.ipAddress } : {}),
          ...(session.userAgent ? { userAgent: session.userAgent } : {}),
          ...(session.impersonatedBy
            ? { impersonatedBy: session.impersonatedBy }
            : {}),
        },
      });
  } catch (error) {
    log.error(`[Auth Audit] Failed to log ${surface} session creation`, {
      error,
    });
  }
}

export async function findDefaultActiveOrganizationId(
  userId: string,
  organizationType: "CLIENT" | "LAB",
): Promise<string | null> {
  const [membership] = await getSystemDb()
    .select({
      organizationId: schema.member.organizationId,
    })
    .from(schema.member)
    .innerJoin(
      schema.organization,
      eq(schema.member.organizationId, schema.organization.id),
    )
    .where(
      and(
        eq(schema.member.userId, userId),
        eq(schema.organization.type, organizationType),
        isNull(schema.organization.deletedAt),
      ),
    )
    .orderBy(asc(schema.member.createdAt))
    .limit(1);

  return membership?.organizationId ?? null;
}

const DEV_LAB_WEB_ORIGINS = ["http://localhost:5173", "https://localhost:5173"];

function resolveLabPasskeyRpId(hostname: string): string {
  const explicit = readEnv("PASSKEY_RP_ID");
  if (explicit) return explicit;

  return hostname.toLowerCase().replace(/^www\./, "");
}

function resolveLabPasskeyOrigins(
  isProduction: boolean,
  primaryOrigin: string,
): string[] {
  const extra = readEnvList("PASSKEY_EXTRA_ORIGINS");
  const base = isProduction ? extra : [...DEV_LAB_WEB_ORIGINS, ...extra];
  return [...new Set([primaryOrigin, ...base])];
}

function createLabPasskeyPluginOptions(isProduction: boolean) {
  const webBaseUrl = resolveWebBaseUrl(isProduction);

  try {
    const url = new URL(webBaseUrl);

    return {
      rpName: "CalibraFácil",
      rpID: resolveLabPasskeyRpId(url.hostname),
      origin: resolveLabPasskeyOrigins(isProduction, url.origin),
      authenticatorSelection: {
        residentKey: "preferred",
        userVerification: "preferred",
      },
      advanced: {
        webAuthnChallengeCookie: "lab-passkey-challenge",
      },
      registration: {
        requireSession: false,
        resolveUser: async ({ context }: { context?: string | null }) => {
          const token = context?.trim();

          if (!token) {
            throw new APIError("BAD_REQUEST", {
              message: "Token de configuração obrigatório",
            });
          }

          const validation = await validateLabAccountSetupToken(token);

          if (!validation.ok) {
            throw new APIError("BAD_REQUEST", {
              message: "Link de configuração inválido ou expirado",
            });
          }

          if (!validation.token.passkeyEnrollmentOpen) {
            throw new APIError("FORBIDDEN", {
              message: "passkey_enrollment_closed",
            });
          }

          return {
            id: validation.token.userId,
            name: validation.token.email,
            displayName: validation.token.email,
          };
        },
        afterVerification: async ({
          ctx,
          user,
          context,
        }: {
          ctx: unknown;
          user: { id: string };
          context?: string | null;
        }) => {
          const token = context?.trim();
          const validation = token
            ? await validateLabAccountSetupToken(token)
            : null;

          if (token && !validation?.ok) {
            throw new APIError("BAD_REQUEST", {
              message: "Link de configuração inválido ou expirado",
            });
          }

          if (validation?.ok) {
            if (validation.token.userId !== user.id) {
              throw new APIError("FORBIDDEN", {
                message: "Link de configuração não pertence a este usuário",
              });
            }

            if (
              signedInUserId(ctx) !== user.id &&
              (!validation.token.passkeyEnrollmentOpen ||
                !(await closeLabAccountSetupEnrollment(validation.token.id)))
            ) {
              throw new APIError("FORBIDDEN", {
                message: "passkey_enrollment_closed",
              });
            }
          }

          await getDb()
            .insert(schema.platformEventLog)
            .values({
              actorUserId: user.id,
              targetUserId: user.id,
              action: "lab_account.passkey_registered",
              entityType: "lab_account_setup_token",
              entityId: validation?.ok ? validation.token.id : null,
              details: validation?.ok
                ? {
                    organizationId: validation.token.organizationId,
                    invitationId: validation.token.invitationId,
                    purpose: validation.token.purpose,
                  }
                : null,
            });
        },
      },
    } satisfies Parameters<typeof passkey>[0];
  } catch {
    return {
      rpName: "CalibraFácil",
      advanced: {
        webAuthnChallengeCookie: "lab-passkey-challenge",
      },
      registration: {
        requireSession: false,
        resolveUser: async () => {
          throw new APIError("BAD_REQUEST", {
            message: "Origem WebAuthn não configurada",
          });
        },
      },
    } satisfies Parameters<typeof passkey>[0];
  }
}

function signedInUserId(ctx: unknown): string | null {
  const session = toRecord(toRecord(toRecord(ctx).context).session);
  const userId = toRecord(session.user).id;
  return typeof userId === "string" ? userId : null;
}

export type LabAuthOptions = {
  ssoIssuerOrigin?: string;
};

function buildLabAuth(options: LabAuthOptions = {}) {
  const sharedConfig = createSharedConfig(
    "lab",
    options.ssoIssuerOrigin ? [options.ssoIssuerOrigin] : [],
  );
  const isProduction = isProductionRuntime();
  const baseURL = createBaseUrlConfig(isProduction);

  return betterAuth({
    ...sharedConfig,
    session: {
      ...sharedConfig.session,
      additionalFields: {
        ssoOrganizationId: {
          type: "string",
          required: false,
          input: false,
        },
      },
    },
    basePath: "/api/auth/lab",
    baseURL,
    onAPIError: {
      errorURL: `${resolveWebBaseUrl(isProduction)}/sign-in?source=sso`,
    },
    databaseHooks: {
      session: {
        create: {
          async before(
            session: {
              activeOrganizationId?: string | null;
              userId: string;
            },
            context: unknown,
          ) {
            const ssoOrganizationId =
              await ssoOrganizationForSessionContext(context);
            if (ssoOrganizationId) {
              return {
                data: {
                  ssoOrganizationId,
                  activeOrganizationId: ssoOrganizationId,
                },
              };
            }

            if (session.activeOrganizationId) {
              return;
            }

            const activeOrganizationId = await findDefaultActiveOrganizationId(
              session.userId,
              "LAB",
            );

            if (!activeOrganizationId) {
              return;
            }

            return {
              data: {
                activeOrganizationId,
              },
            };
          },
          async after(session: CreatedAuthSessionRecord) {
            await logAuthSessionCreated("lab", session);
            await closeLabAccountSetupEnrollmentsForUser(session.userId).catch(
              (error: unknown) => {
                log.error(
                  "[Lab Auth] Failed to close account setup enrolment at sign-in",
                  { error },
                );
              },
            );
          },
        },
      },
    },
    advanced: {
      ...sharedConfig.advanced,
      cookiePrefix: "lab",
    },
    plugins: [
      passkey(createLabPasskeyPluginOptions(isProduction)),
      magicLink({
        expiresIn: 60 * 10,
        sendMagicLink: sendLabMagicLink,
        disableSignUp: true,
        storeToken: { type: "custom-hasher", hash: hashMagicLinkTokenAsync },
        rateLimit: {
          window: 60,
          max: 5,
        },
      }),
      emailOTP({
        expiresIn: 60 * 10,
        disableSignUp: true,
        storeOTP: "hashed",
        rateLimit: {
          window: 60,
          max: 5,
        },
        sendVerificationOTP: sendLabVerificationOtp,
      }),
      createOrganizationPlugin(),
      ssoConfinementPlugin(),
      sso({
        providersLimit: async () => Number.MAX_SAFE_INTEGER,
        disableImplicitSignUp: true,
        organizationProvisioning: {
          disabled: true,
        },
        domainVerification: {
          enabled: true,
        },
      }),
    ],
  });
}

function buildPortalAuth() {
  const sharedConfig = createSharedConfig("portal");
  const isProduction = isProductionRuntime();
  const baseURL = createBaseUrlConfig(isProduction);

  return betterAuth({
    ...sharedConfig,
    basePath: "/api/auth/portal",
    baseURL,
    databaseHooks: {
      session: {
        create: {
          async before(session: {
            activeOrganizationId?: string | null;
            userId: string;
          }) {
            if (session.activeOrganizationId) {
              return;
            }

            const activeOrganizationId = await findDefaultActiveOrganizationId(
              session.userId,
              "CLIENT",
            );

            if (!activeOrganizationId) {
              return;
            }

            return {
              data: {
                activeOrganizationId,
              },
            };
          },
          async after(session: CreatedAuthSessionRecord) {
            await logAuthSessionCreated("portal", session);
          },
        },
      },
    },
    advanced: {
      ...sharedConfig.advanced,
      cookiePrefix: "portal",
    },
    plugins: [
      magicLink({
        expiresIn: 60 * 10,
        sendMagicLink: sendPortalMagicLink,
        storeToken: { type: "custom-hasher", hash: hashMagicLinkTokenAsync },
        rateLimit: {
          window: 60,
          max: 5,
        },
      }),
      createOrganizationPlugin(),
    ],
  });
}

type LabAuth = ReturnType<typeof buildLabAuth>;
type PortalAuth = ReturnType<typeof buildPortalAuth>;

let cachedLabAuth: { key: string; auth: LabAuth } | null = null;
let cachedPortalAuth: { key: string; auth: PortalAuth } | null = null;

export function createLabAuth(options: LabAuthOptions = {}): LabAuth {
  if (options.ssoIssuerOrigin) return buildLabAuth(options);
  const key = environmentFingerprint();
  if (cachedLabAuth?.key !== key) {
    cachedLabAuth = { key, auth: buildLabAuth() };
  }
  return cachedLabAuth.auth;
}

export function createPortalAuth(): PortalAuth {
  const key = environmentFingerprint();
  if (cachedPortalAuth?.key !== key) {
    cachedPortalAuth = { key, auth: buildPortalAuth() };
  }
  return cachedPortalAuth.auth;
}
