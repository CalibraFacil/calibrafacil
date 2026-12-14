import { execSync } from "node:child_process";
import { beforeEach, inject, vi } from "vitest";
import { assertEphemeralTestDb } from "./guard";
import { installTenantSqlGuard } from "./tenant-sql-guard";
import { installReportProbes } from "./app-role-mode";
import { checkEndpointResponses } from "../../src/lib/endpoint-response-check";

checkEndpointResponses();

const baseUrl = inject("testDbBaseUrl");
const template = inject("testDbTemplate");

const poolId = process.env.VITEST_POOL_ID ?? "0";
const workerDbName = `calibra_w${poolId}`;
const workerUrl = `${baseUrl}/${workerDbName}`;

assertEphemeralTestDb(workerUrl);

function pgEnvFromBaseUrl(rawBaseUrl: string): Record<string, string> {
  const u = new URL(`${rawBaseUrl}/postgres`);
  return {
    PGHOST: u.hostname,
    PGPORT: u.port || "5432",
    PGUSER: decodeURIComponent(u.username || "postgres"),
    PGPASSWORD: decodeURIComponent(u.password || ""),
  };
}

const pgEnv = { ...process.env, ...pgEnvFromBaseUrl(baseUrl) };

execSync(
  `psql -d postgres -c "DROP DATABASE IF EXISTS ${workerDbName}" -c "CREATE DATABASE ${workerDbName} TEMPLATE ${template}"`,
  { env: pgEnv, stdio: "inherit" },
);

process.env.DATABASE_URL = workerUrl;
process.env.DATABASE_OWNER_URL = workerUrl;

await installReportProbes();

vi.mock("@calibra-facil/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@calibra-facil/db")>();
  const { appRoleDatabase } = await import("./app-role-mode");
  return appRoleDatabase(actual);
});

vi.mock("hono", async (importOriginal) => {
  const actual = await importOriginal<typeof import("hono")>();
  const { appRoleHono } = await import("./app-role-mode");
  return appRoleHono(actual);
});

const { getSessionMock, portalGetSessionMock } = vi.hoisted(() => ({
  getSessionMock: vi.fn(),
  portalGetSessionMock: vi.fn(),
}));

export const labGetSessionMock = getSessionMock;

vi.mock("@calibra-facil/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@calibra-facil/auth")>();
  return {
    ...actual,
    createLabAuth: () => ({ api: { getSession: getSessionMock } }),
    createPortalAuth: () => ({
      api: {
        getSession: portalGetSessionMock,
        hasPermission: async () => ({ success: true }),
      },
    }),
  };
});

export type TestSession = {
  user: {
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
    role: string | null;
    banned: boolean;
    createdAt: Date;
    updatedAt: Date;
  };
  session: {
    id: string;
    userId: string;
    activeOrganizationId: string;
    expiresAt: Date;
    createdAt: Date;
    updatedAt: Date;
    token: string;
    impersonatedBy: string | null;
  };
};

export function sessionFor(params: {
  userId: string;
  organizationId: string;
}): TestSession {
  const now = new Date("2026-01-01T00:00:00.000Z");
  return {
    user: {
      id: params.userId,
      name: "Test User",
      email: `${params.userId}@lab.test`,
      emailVerified: true,
      role: null,
      banned: false,
      createdAt: now,
      updatedAt: now,
    },
    session: {
      id: `sess-${params.userId}`,
      userId: params.userId,
      activeOrganizationId: params.organizationId,
      expiresAt: new Date("2099-01-01T00:00:00.000Z"),
      createdAt: now,
      updatedAt: now,
      token: `tok-${params.userId}`,
      impersonatedBy: null,
    },
  };
}

export function loginAs(params: { userId: string; organizationId: string }) {
  getSessionMock.mockResolvedValue(sessionFor(params));
}

export function loginPerRequestHeader(organizationId: string) {
  getSessionMock.mockImplementation(async (input: { headers: Headers }) => {
    const userId = input.headers.get("x-test-user-id");
    return userId ? sessionFor({ userId, organizationId }) : null;
  });
}

export function logout() {
  getSessionMock.mockResolvedValue(null);
}

export function loginAsPortal(params: {
  userId: string;
  organizationId: string;
}) {
  portalGetSessionMock.mockImplementation(async () => {
    const { ensureLegacyPortalAccess } = await import("./portal-login");
    const accessId = await ensureLegacyPortalAccess(
      params.userId,
      params.organizationId,
    );
    const session = sessionFor(params);
    return {
      ...session,
      session: { ...session.session, activeAccessId: accessId },
    };
  });
}

export function logoutPortal() {
  portalGetSessionMock.mockResolvedValue(null);
}

beforeEach(() => {
  getSessionMock.mockReset();
  portalGetSessionMock.mockReset();
});

installTenantSqlGuard();
