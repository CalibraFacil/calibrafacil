import type { Context } from "hono";
import { createRouter } from "../../../server/router";
import { ssoEndpoints } from "@calibra-facil/contracts";
import { z } from "zod";
import { ssoProvider } from "@calibra-facil/db/schema";
import { createLabAuth } from "@calibra-facil/auth";
import { and, eq } from "drizzle-orm";
import {
  requireRole,
  type AuthVariables,
} from "../../../middleware/permission";
import { writeOrganizationAuditEvent } from "../../../lib/audit";
import { findLabSsoProviderBySlug } from "../identity";
import {
  DomainError,
  conflict,
  invalid,
  notFound,
} from "../../../lib/domain-errors";
import { withOrg, type OrgActor } from "../../../lib/org-context";
import { mount } from "../../../lib/endpoint-mount";
import { orgDb } from "../../../lib/org-db";
import { requestActor } from "../../../middleware/request-actor";
import { readAuthConfig, readOriginsConfig } from "@calibra-facil/config";

const providerOidcConfigSchema = z.object({
  discoveryEndpoint: z.string().optional(),
  authorizationEndpoint: z.string().optional(),
  tokenEndpoint: z.string().optional(),
  userInfoEndpoint: z.string().optional(),
  jwksEndpoint: z.string().optional(),
  scopes: z.array(z.string()).optional(),
  clientId: z.string().optional(),
  pkce: z.boolean().optional(),
  tokenEndpointAuthentication: z.string().optional(),
});

const domainVerificationResponseSchema = z.object({
  domainVerificationToken: z.string().optional(),
});

const requiredDomainVerificationResponseSchema = z.object({
  domainVerificationToken: z.string(),
});

const ssoStartResponseSchema = z.object({
  url: z.string(),
  redirect: z.boolean(),
});

type SsoProviderRow = typeof ssoProvider.$inferSelect;

function getApiBaseURL() {
  return readOriginsConfig().apiBaseUrl;
}

function getDashboardBaseURL() {
  return readOriginsConfig().appBaseUrl;
}

function normalizeDomain(value: string): string | null {
  const candidate = value.includes("://") ? value : `https://${value}`;

  try {
    const url = new URL(candidate);
    if (!url.hostname) return null;
    return url.origin;
  } catch {
    return null;
  }
}

function buildDiscoveryEndpoint(issuer: string) {
  const base = issuer.endsWith("/") ? issuer : `${issuer}/`;
  return new URL(".well-known/openid-configuration", base).toString();
}

function parseScopes(rawScopes?: string[]) {
  const scopes = rawScopes?.map((scope) => scope.trim()).filter(Boolean) ?? [
    "openid",
    "email",
    "profile",
  ];

  return [...new Set(scopes)];
}

function maskClientId(clientId?: string | null) {
  if (!clientId) return null;
  return clientId.length <= 4 ? clientId : clientId.slice(-4);
}

function parseProviderConfig(provider: SsoProviderRow) {
  try {
    if (!provider.oidcConfig) return null;
    const parsed: unknown = JSON.parse(provider.oidcConfig);
    const config = providerOidcConfigSchema.safeParse(parsed);
    return config.success ? config.data : null;
  } catch {
    return null;
  }
}

function getProviderDnsHost(provider: Pick<SsoProviderRow, "domain">) {
  try {
    return new URL(provider.domain).hostname;
  } catch {
    return provider.domain;
  }
}

function buildVerificationRecord(
  provider: Pick<SsoProviderRow, "providerId" | "domain">,
  token: string,
) {
  return {
    type: "TXT" as const,
    host: getProviderDnsHost(provider),
    value: `better-auth-token-${provider.providerId}=${token}`,
  };
}

function serializeProvider(provider: SsoProviderRow) {
  const oidcConfig = parseProviderConfig(provider);

  return {
    id: provider.id,
    providerId: provider.providerId,
    issuer: provider.issuer,
    domain: provider.domain,
    domainHost: getProviderDnsHost(provider),
    domainVerified: provider.domainVerified ?? false,
    organizationId: provider.organizationId,
    type: provider.oidcConfig ? "oidc" : "unknown",
    oidcConfig: oidcConfig
      ? {
          discoveryEndpoint: oidcConfig.discoveryEndpoint ?? null,
          authorizationEndpoint: oidcConfig.authorizationEndpoint ?? null,
          tokenEndpoint: oidcConfig.tokenEndpoint ?? null,
          userInfoEndpoint: oidcConfig.userInfoEndpoint ?? null,
          jwksEndpoint: oidcConfig.jwksEndpoint ?? null,
          scopes: oidcConfig.scopes ?? [],
          pkce: oidcConfig.pkce ?? true,
          clientIdLastFour: maskClientId(oidcConfig.clientId),
          tokenEndpointAuthentication:
            oidcConfig.tokenEndpointAuthentication ?? null,
        }
      : null,
    redirectURI: `${getApiBaseURL()}/api/auth/lab/sso/callback/${provider.providerId}`,
  };
}

function buildAuthHeaders(requestHeaders: Headers, issuerOrigin?: string) {
  const headers = new Headers(requestHeaders);

  if (issuerOrigin) {
    headers.set("x-sso-issuer-origin", issuerOrigin);
  }

  return headers;
}

function normalizeDashboardRedirectPath(value: string | undefined) {
  if (!value || value.startsWith("//")) return "/dashboard";

  try {
    const url = new URL(value, "https://calibra.local");
    const path = `${url.pathname}${url.search}${url.hash}`;
    const isDashboardPath =
      path === "/dashboard" ||
      path.startsWith("/dashboard/") ||
      path.startsWith("/dashboard?") ||
      path.startsWith("/dashboard#");

    return url.origin === "https://calibra.local" && isDashboardPath
      ? path
      : "/dashboard";
  } catch {
    return "/dashboard";
  }
}

async function forwardBetterAuthError(
  c: {
    json: (body: unknown, status?: number) => Response;
  },
  response: Response,
  fallbackMessage: string,
) {
  const contentType = response.headers.get("content-type") ?? "";

  if (contentType.includes("application/json")) {
    const data = await response
      .json()
      .catch(() => ({ error: fallbackMessage }));
    return c.json(data, response.status);
  }

  const text = await response.text().catch(() => "");
  return c.json({ error: text || fallbackMessage }, response.status);
}

/**
 * Copies every `Set-Cookie` of a Better Auth response onto the route's own
 * answer. `signInSSO` keeps the OAuth state in a signed cookie (`lab.state`)
 * that its callback compares with the `state` the IdP sends back: a route that
 * reads only the JSON body drops it, and every callback then fails with
 * `state_security_mismatch`. The cookie is the only header the browser needs
 * from that response (the body carries the IdP URL).
 */
function forwardSetCookies(c: Context, response: Response) {
  for (const cookie of response.headers.getSetCookie()) {
    c.header("Set-Cookie", cookie, { append: true });
  }
}

/**
 * The laboratory's SSO provider row (`sso_provider` is a tenant table), read in
 * a short transaction that names the laboratory. The calls to Better Auth that
 * create / verify / delete the provider run on its own connection, never inside
 * this transaction.
 */
async function getOrganizationProvider(organizationId: string) {
  const [provider] = await orgDb(organizationId).transaction((tx) =>
    tx
      .select()
      .from(ssoProvider)
      .where(eq(ssoProvider.organizationId, organizationId))
      .limit(1),
  );
  return provider;
}

async function getProviderById(organizationId: string, providerId: string) {
  const [provider] = await orgDb(organizationId).transaction((tx) =>
    tx
      .select()
      .from(ssoProvider)
      .where(
        and(
          eq(ssoProvider.organizationId, organizationId),
          eq(ssoProvider.providerId, providerId),
        ),
      )
      .limit(1),
  );
  return provider;
}

/**
 * The one-button sign-in of a one-laboratory instance.
 *
 * The laboratory is the one the operator names (`SSO_DEFAULT_ORGANIZATION`), never
 * the instance's only provider found by counting: on an instance serving several
 * laboratories, the first one to configure SSO would otherwise put its IdP in
 * front of every other laboratory's people, and its name in front of anonymous
 * visitors, and the button would silently vanish when a second laboratory added
 * its own. Only the operator knows the instance is one laboratory.
 */
function instanceOrganizationSlug(): string | undefined {
  return readAuthConfig().ssoDefaultOrganization;
}

/**
 * A laboratory's provider, by the laboratory's slug, when it can sign people in
 * (a LAB organization, a provider, its domain verified); null otherwise. One
 * statement whatever is missing: the public routes answer every "no" alike.
 */
async function findUsableSsoProvider(slug: string) {
  const row = await findLabSsoProviderBySlug(slug);
  if (!row?.providerId || !row.issuer || !row.domainVerified) return null;
  return {
    organizationSlug: row.organizationSlug,
    providerId: row.providerId,
    issuer: row.issuer,
  };
}

/** The instance laboratory's provider, when it can sign people in. */
async function findInstanceSsoProvider() {
  const slug = instanceOrganizationSlug();
  return slug ? findUsableSsoProvider(slug) : null;
}

/**
 * The one answer of `POST /api/sso/start` for an unknown slug, a laboratory
 * without SSO and a provider whose domain is not verified: the same status,
 * body and round trip, so an anonymous visitor cannot learn which laboratories
 * exist or have SSO.
 */
function ssoUnavailable() {
  return notFound(
    "sso_unavailable",
    "O SSO nao esta disponivel para esta organizacao.",
  );
}

/**
 * Where Better Auth sends the person when the sign-in fails after the IdP
 * (refused, expired, no account): the sign-in page, which reads `error` (Better
 * Auth's code) and shows the reason; `source=sso` tells it the error is an SSO
 * one, and `redirect` keeps the page they asked for.
 */
function ssoErrorCallbackURL(redirectPath: string) {
  const url = new URL("/sign-in", getDashboardBaseURL());
  url.searchParams.set("source", "sso");
  url.searchParams.set("redirect", redirectPath);
  return url.toString();
}

/**
 * Identity services people recognise by name, by the host of their issuer.
 * Any other issuer (Keycloak, authentik, an ADFS of the laboratory's own) shows
 * its host name.
 */
const KNOWN_IDENTITY_PROVIDERS: ReadonlyArray<{
  readonly domain: string;
  readonly name: string;
}> = [
  { domain: "login.microsoftonline.com", name: "Microsoft" },
  { domain: "login.microsoftonline.us", name: "Microsoft" },
  { domain: "sts.windows.net", name: "Microsoft" },
  { domain: "ciamlogin.com", name: "Microsoft" },
  { domain: "accounts.google.com", name: "Google" },
  { domain: "okta.com", name: "Okta" },
  { domain: "oktapreview.com", name: "Okta" },
  { domain: "okta-emea.com", name: "Okta" },
  { domain: "auth0.com", name: "Auth0" },
  { domain: "onelogin.com", name: "OneLogin" },
  { domain: "jumpcloud.com", name: "JumpCloud" },
];

function identityProviderName(issuer: string): string {
  let host: string;
  try {
    host = new URL(issuer).hostname.toLowerCase();
  } catch {
    return issuer;
  }
  const known = KNOWN_IDENTITY_PROVIDERS.find(
    ({ domain }) => host === domain || host.endsWith(`.${domain}`),
  );
  return known?.name ?? host;
}

function ssoProviderNotFound() {
  return notFound("sso_provider_not_found", "Provedor SSO nao encontrado");
}

/** The audit entry of a provider change, in a transaction that names the laboratory. */
function writeSsoAuditEvent(
  actor: OrgActor,
  params: Parameters<typeof writeOrganizationAuditEvent>[0],
) {
  return withOrg(params.organizationId, actor, (ctx) =>
    writeOrganizationAuditEvent(params, ctx.o),
  );
}

const PREFIX = "/api/sso";

export const ssoRouter = createRouter<{ Variables: AuthVariables }>();

mount(
  ssoRouter,
  PREFIX,
  ssoEndpoints.getProviders,
  [requireRole(["admin", "owner"])],
  async (c) => {
    const member = c.get("member");
    const provider = await getOrganizationProvider(member.organizationId);
    return {
      provider: provider ? serializeProvider(provider) : null,
      access: {
        role: member.role,
        canCreate: member.role === "owner",
        canManage: member.role === "owner",
        canDelete: member.role === "owner",
      },
    };
  },
);

mount(
  ssoRouter,
  PREFIX,
  ssoEndpoints.createProvider,
  [requireRole(["owner"])],
  async (c, { body }) => {
    const member = c.get("member");
    const session = c.get("session");
    const input = body;
    const normalizedDomain = normalizeDomain(input.domain);

    if (!normalizedDomain) {
      throw invalid("invalid_request", "Dominio invalido");
    }

    const existingProvider = await getOrganizationProvider(
      member.organizationId,
    );

    if (existingProvider) {
      throw conflict(
        "conflict",
        "Esta organizacao ja possui um provedor SSO configurado.",
      );
    }

    const auth = createLabAuth();
    const issuerOrigin = new URL(input.issuer).origin;
    const response = await auth.api.registerSSOProvider({
      body: {
        providerId: input.providerId,
        issuer: input.issuer,
        domain: normalizedDomain,
        organizationId: member.organizationId,
        oidcConfig: {
          clientId: input.clientId,
          clientSecret: input.clientSecret,
          discoveryEndpoint: buildDiscoveryEndpoint(input.issuer),
          pkce: true,
          scopes: parseScopes(input.scopes),
        },
      },
      headers: buildAuthHeaders(c.req.raw.headers, issuerOrigin),
      asResponse: true,
    });

    if (!response.ok) {
      return forwardBetterAuthError(
        c,
        response,
        "Falha ao registrar provedor SSO",
      );
    }

    const data = domainVerificationResponseSchema.parse(await response.json());
    const provider = await getOrganizationProvider(member.organizationId);

    if (!provider) {
      throw new DomainError({
        code: "sso_provider_reload_failed",
        status: 500,
        message:
          "Provedor criado, mas nao foi possivel recarregar a configuracao.",
      });
    }

    await writeSsoAuditEvent(requestActor(c), {
      organizationId: member.organizationId,
      actorUserId: session.user.id,
      actorMemberId: member.id,
      action: "sso.provider.created",
      entityType: "sso_provider",
      entityId: provider.providerId,
      details: {
        providerId: provider.providerId,
        issuer: provider.issuer,
        domain: provider.domain,
        domainVerified: provider.domainVerified ?? false,
      },
    });

    return {
      provider: serializeProvider(provider),
      verificationRecord: data.domainVerificationToken
        ? buildVerificationRecord(provider, data.domainVerificationToken)
        : null,
    };
  },
);

mount(
  ssoRouter,
  PREFIX,
  ssoEndpoints.requestDomainVerification,
  [requireRole(["owner"])],
  async (c, { params }) => {
    const member = c.get("member");
    const session = c.get("session");
    const { providerId } = params;
    const provider = await getProviderById(member.organizationId, providerId);

    if (!provider) {
      throw ssoProviderNotFound();
    }

    const auth = createLabAuth();
    const response = await auth.api.requestDomainVerification({
      body: { providerId },
      headers: buildAuthHeaders(c.req.raw.headers),
      asResponse: true,
    });

    if (!response.ok) {
      return forwardBetterAuthError(
        c,
        response,
        "Falha ao gerar novo token de verificacao",
      );
    }

    const data = requiredDomainVerificationResponseSchema.parse(
      await response.json(),
    );

    await writeSsoAuditEvent(requestActor(c), {
      organizationId: member.organizationId,
      actorUserId: session.user.id,
      actorMemberId: member.id,
      action: "sso.provider.domain_verification.requested",
      entityType: "sso_provider",
      entityId: provider.providerId,
      details: {
        providerId: provider.providerId,
        domain: provider.domain,
        verificationHost: getProviderDnsHost(provider),
        verificationTokenIssued: Boolean(data.domainVerificationToken),
      },
    });

    return {
      verificationRecord: buildVerificationRecord(
        provider,
        data.domainVerificationToken,
      ),
    };
  },
);

mount(
  ssoRouter,
  PREFIX,
  ssoEndpoints.verifyDomain,
  [requireRole(["owner"])],
  async (c, { params }) => {
    const member = c.get("member");
    const session = c.get("session");
    const { providerId } = params;
    const provider = await getProviderById(member.organizationId, providerId);

    if (!provider) {
      throw ssoProviderNotFound();
    }

    const auth = createLabAuth();
    const response = await auth.api.verifyDomain({
      body: { providerId },
      headers: buildAuthHeaders(c.req.raw.headers),
      asResponse: true,
    });

    if (!response.ok && response.status !== 204) {
      return forwardBetterAuthError(c, response, "Falha ao verificar dominio");
    }

    const refreshedProvider = await getOrganizationProvider(
      member.organizationId,
    );

    if (!refreshedProvider) {
      throw new DomainError({
        code: "sso_provider_reload_failed",
        status: 500,
        message:
          "Dominio verificado, mas o provedor nao foi encontrado apos a atualizacao.",
      });
    }

    await writeSsoAuditEvent(requestActor(c), {
      organizationId: member.organizationId,
      actorUserId: session.user.id,
      actorMemberId: member.id,
      action: "sso.provider.domain_verified",
      entityType: "sso_provider",
      entityId: refreshedProvider.providerId,
      details: {
        providerId: refreshedProvider.providerId,
        domain: refreshedProvider.domain,
        domainVerified: refreshedProvider.domainVerified ?? false,
      },
    });

    return { provider: serializeProvider(refreshedProvider) };
  },
);

mount(
  ssoRouter,
  PREFIX,
  ssoEndpoints.deleteProvider,
  [requireRole(["owner"])],
  async (c, { params }) => {
    const member = c.get("member");
    const session = c.get("session");
    const { providerId } = params;
    // Intentionally allow deletion after downgrade so organizations can
    // clean up stale SSO configuration even when SSO sign-in is blocked.
    const provider = await getProviderById(member.organizationId, providerId);

    if (!provider) {
      throw ssoProviderNotFound();
    }

    const auth = createLabAuth();
    const response = await auth.api.deleteSSOProvider({
      body: { providerId },
      headers: buildAuthHeaders(c.req.raw.headers),
      asResponse: true,
    });

    if (!response.ok) {
      return forwardBetterAuthError(
        c,
        response,
        "Falha ao remover provedor SSO",
      );
    }

    await writeSsoAuditEvent(requestActor(c), {
      organizationId: member.organizationId,
      actorUserId: session.user.id,
      actorMemberId: member.id,
      action: "sso.provider.deleted",
      entityType: "sso_provider",
      entityId: provider.providerId,
      details: {
        providerId: provider.providerId,
        issuer: provider.issuer,
        domain: provider.domain,
        domainVerified: provider.domainVerified ?? false,
      },
    });

    return c.body(null, 204);
  },
);

mount(ssoRouter, PREFIX, ssoEndpoints.instanceProvider, [], async () => {
  const provider = await findInstanceSsoProvider();
  return {
    provider: provider ? { name: identityProviderName(provider.issuer) } : null,
  };
});

mount(ssoRouter, PREFIX, ssoEndpoints.start, [], async (c, { body }) => {
  const input = body;
  const redirectPath = normalizeDashboardRedirectPath(input.redirectPath);
  // No slug: the one-button sign-in, for the instance's own laboratory.
  const organizationSlug = input.organizationSlug ?? instanceOrganizationSlug();

  if (!organizationSlug) {
    throw invalid("invalid_request", "Informe o slug do laboratorio.");
  }

  const provider = await findUsableSsoProvider(organizationSlug);

  if (!provider) {
    throw ssoUnavailable();
  }

  const auth = createLabAuth();
  const response = await auth.api.signInSSO({
    body: {
      organizationSlug: provider.organizationSlug,
      providerType: "oidc",
      callbackURL: `${getDashboardBaseURL()}${redirectPath}`,
      errorCallbackURL: ssoErrorCallbackURL(redirectPath),
      ...(input.email ? { loginHint: input.email } : {}),
    },
    headers: buildAuthHeaders(c.req.raw.headers),
    asResponse: true,
  });

  if (!response.ok) {
    return forwardBetterAuthError(
      c,
      response,
      "Falha ao iniciar login via SSO",
    );
  }

  const payload = ssoStartResponseSchema.parse(await response.json());
  forwardSetCookies(c, response);

  return payload;
});
