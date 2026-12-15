import { roleNameFromUnknown, roles } from "@calibra-facil/auth/access";
import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import {
  SSO_SESSION_CONFINED,
  createLabAuth,
  createPortalAuth,
} from "@calibra-facil/auth";
import {
  member as memberTable,
  organization as organizationTable,
  type MemberUnitRole,
} from "@calibra-facil/db/schema";
import { eq, and } from "drizzle-orm";
import type { PermissionCheck, RoleName } from "@calibra-facil/auth/access";
import {
  resolveMemberUnitScope,
  type ResolvedUnit,
  getUnitGovernanceAccess as getGovernanceAccessFromScope,
  type UnitGovernanceAccess,
} from "../lib/units";
import { orgDb } from "../lib/org-db";
import { forbidden } from "../lib/domain-errors";
import {
  resolveActivePortalAccess,
  type PortalAccessData,
} from "../lib/portal-access";
import { toRecord } from "@calibra-facil/shared/record";
import { resolveLabTimeZone } from "@calibra-facil/shared/calendar-date";

export interface SessionData {
  user: {
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
    role?: string | null;
    banned?: boolean | null;
    banReason?: string | null;
    banExpires?: Date | null;
    image?: string | null;
    createdAt: Date;
    updatedAt: Date;
  };
  session: {
    id: string;
    userId: string;
    activeOrganizationId?: string | null;
    ssoOrganizationId?: string | null;
    activeAccessId?: number | null;
    expiresAt: Date;
    createdAt: Date;
    updatedAt: Date;
    token: string;
    impersonatedBy?: string | null;
  };
}

export interface MemberData {
  id: string;
  role: RoleName;
  organizationId: string;
  organizationType: OrgType;
  timeZone?: string;
  userId: string;
  activeUnitId: number | null;
  activeUnitName: string | null;
  accessibleUnitIds: number[];
  accessibleUnits: ResolvedUnit[];
  selectedUnitScope: "all" | "unit";
  canAccessAllUnits: boolean;
  unitRole: MemberUnitRole | null;
}

export type GovernanceAccess = UnitGovernanceAccess;

export function memberTimeZone(member: Pick<MemberData, "timeZone">): string {
  return resolveLabTimeZone(member.timeZone);
}

type AuthSource = "lab" | "portal";

export interface AuthVariables {
  session: SessionData;
  member: MemberData;
  authSource: AuthSource;
  portalAccess: PortalAccessData;
  serverTiming?: ServerTimingMetric[];
  requestLabAuth?: ReturnType<typeof createLabAuth>;
  requestPortalAuth?: ReturnType<typeof createPortalAuth>;
}

export interface ServerTimingMetric {
  name: string;
  dur: number;
  desc?: string;
}

const SERVER_TIMING_KEY = "serverTiming";
const requestLabAuthCache = new WeakMap<
  object,
  ReturnType<typeof createLabAuth>
>();
const requestPortalAuthCache = new WeakMap<
  object,
  ReturnType<typeof createPortalAuth>
>();
const serverTimingCache = new WeakMap<object, ServerTimingMetric[]>();

function isDate(value: unknown): value is Date {
  return value instanceof Date;
}

function isNullableDate(value: unknown): value is Date | null | undefined {
  return value === null || value === undefined || isDate(value);
}

function isSessionData(value: unknown): value is SessionData {
  const sessionData = toRecord(value);
  const user = toRecord(sessionData.user);
  const session = toRecord(sessionData.session);

  return (
    typeof user.id === "string" &&
    typeof user.name === "string" &&
    typeof user.email === "string" &&
    typeof user.emailVerified === "boolean" &&
    (user.role === undefined ||
      user.role === null ||
      typeof user.role === "string") &&
    (user.banned === undefined ||
      user.banned === null ||
      typeof user.banned === "boolean") &&
    (user.banReason === undefined ||
      user.banReason === null ||
      typeof user.banReason === "string") &&
    isNullableDate(user.banExpires) &&
    (user.image === undefined ||
      user.image === null ||
      typeof user.image === "string") &&
    isDate(user.createdAt) &&
    isDate(user.updatedAt) &&
    typeof session.id === "string" &&
    typeof session.userId === "string" &&
    (session.activeOrganizationId === undefined ||
      session.activeOrganizationId === null ||
      typeof session.activeOrganizationId === "string") &&
    (session.ssoOrganizationId === undefined ||
      session.ssoOrganizationId === null ||
      typeof session.ssoOrganizationId === "string") &&
    (session.activeAccessId === undefined ||
      session.activeAccessId === null ||
      typeof session.activeAccessId === "number") &&
    isDate(session.expiresAt) &&
    isDate(session.createdAt) &&
    isDate(session.updatedAt) &&
    typeof session.token === "string" &&
    (session.impersonatedBy === undefined ||
      session.impersonatedBy === null ||
      typeof session.impersonatedBy === "string")
  );
}

function requireSessionData(value: unknown): SessionData {
  if (!isSessionData(value)) {
    throw new HTTPException(401, { message: "Invalid session" });
  }

  return value;
}

function isOrgType(value: unknown): value is OrgType {
  return value === "LAB" || value === "CLIENT";
}

function orgTypeFromUnknown(value: unknown): OrgType {
  return isOrgType(value) ? value : "LAB";
}

function getRequestLabAuth(c: {
  get: (key: string) => unknown;
  set: (key: string, value: unknown) => void;
}) {
  const existing = requestLabAuthCache.get(c);
  if (existing) return existing;

  const auth = createLabAuth();
  requestLabAuthCache.set(c, auth);
  c.set("requestLabAuth", auth);
  return auth;
}

function getRequestPortalAuth(c: {
  get: (key: string) => unknown;
  set: (key: string, value: unknown) => void;
}) {
  const existing = requestPortalAuthCache.get(c);
  if (existing) return existing;

  const auth = createPortalAuth();
  requestPortalAuthCache.set(c, auth);
  c.set("requestPortalAuth", auth);
  return auth;
}

function getServerTimingBuffer(c: {
  get: (key: string) => unknown;
  set: (key: string, value: unknown) => void;
}): ServerTimingMetric[] {
  const existing = serverTimingCache.get(c);
  if (existing) return existing;

  const created: ServerTimingMetric[] = [];
  serverTimingCache.set(c, created);
  c.set(SERVER_TIMING_KEY, created);
  return created;
}

export function addServerTiming(
  c: {
    get: (key: string) => unknown;
    set: (key: string, value: unknown) => void;
  },
  name: string,
  startedAt: number,
  desc?: string,
) {
  const dur = Math.max(0, performance.now() - startedAt);
  getServerTimingBuffer(c).push({ name, dur, desc });
}

function applyServerTimingHeader(c: {
  get: (key: string) => unknown;
  header?: (name: string, value: string) => void;
}) {
  if (!c.header) return;

  const entries = serverTimingCache.get(c) ?? [];
  if (entries.length === 0) return;

  const value = entries
    .map((entry) => {
      const durPart = `dur=${entry.dur.toFixed(2)}`;
      const descPart = entry.desc ? `;desc="${entry.desc}"` : "";
      return `${entry.name};${durPart}${descPart}`;
    })
    .join(", ");

  c.header("Server-Timing", value);
}

export function hasPermissionLocally(
  role: RoleName,
  permissions: PermissionCheck,
) {
  try {
    switch (role) {
      case "owner":
        return roles.owner.authorize(permissions).success;
      case "admin":
        return roles.admin.authorize(permissions).success;
      case "technician":
        return roles.technician.authorize(permissions).success;
      case "operator":
        return roles.operator.authorize(permissions).success;
      case "client_user":
        return roles.client_user.authorize(permissions).success;
      case "member":
        return roles.member.authorize(permissions).success;
    }
  } catch {
    return false;
  }
}

const UNIT_SCOPED_RESOURCES = new Set([
  "calibration",
  "request",
  "standard",
  "equipment",
  "certificate",
  "report",
  "audit",
  "service",
  "service_order",
]);

const UNIT_ELEVATED_ACTIONS = new Set([
  "non_conformance:create",
  "capa:create",
  "proficiency_test:create",
  "spc:create",
  "competence:create",
]);

function isUnitElevationEligible(permissions: PermissionCheck): boolean {
  return Object.entries(permissions).every(
    ([resource, actions]) =>
      UNIT_SCOPED_RESOURCES.has(resource) ||
      (actions ?? []).every((action) =>
        UNIT_ELEVATED_ACTIONS.has(`${resource}:${action}`),
      ),
  );
}

export function getEffectivePermissionRole(
  member: Pick<MemberData, "role" | "unitRole">,
  permissions: PermissionCheck,
): RoleName {
  if (member.role === "owner" || member.role === "admin") {
    return member.role;
  }

  if (!isUnitElevationEligible(permissions)) {
    return member.role;
  }

  if (member.unitRole === "unit_admin") {
    return "admin";
  }

  if (member.unitRole === "technician") {
    return "technician";
  }

  return member.role;
}

export function getCalibrationAuthorizationRole(
  member: Pick<MemberData, "role" | "unitRole">,
): RoleName {
  if (member.role === "owner" || member.role === "admin") {
    return member.role;
  }

  if (member.unitRole === "unit_admin") {
    return "admin";
  }

  if (member.unitRole === "technician") {
    return "technician";
  }

  return member.role;
}

export function getGovernanceAccess(
  member: Pick<
    MemberData,
    "role" | "unitRole" | "accessibleUnitIds" | "canAccessAllUnits"
  >,
): GovernanceAccess {
  return getGovernanceAccessFromScope(member);
}

export async function readLabSession(c: {
  get: (key: string) => unknown;
  set: (key: string, value: unknown) => void;
  req: { raw: Request };
}): Promise<SessionData | null> {
  const session: unknown = await getRequestLabAuth(c).api.getSession({
    headers: c.req.raw.headers,
  });
  return isSessionData(session) ? session : null;
}

export const requireLabAuth = createMiddleware<{ Variables: AuthVariables }>(
  async (c, next) => {
    const authStartedAt = performance.now();
    const labAuth = getRequestLabAuth(c);
    const session = await labAuth.api.getSession({
      headers: c.req.raw.headers,
    });

    if (!session) {
      throw new HTTPException(401, { message: "Unauthorized" });
    }

    c.set("session", requireSessionData(session));
    c.set("authSource", "lab");
    addServerTiming(c, "auth", authStartedAt, "lab");

    await next();
  },
);

export async function optionalPortalLabOrganizationId(c: {
  get: (key: string) => unknown;
  set: (key: string, value: unknown) => void;
  req: { raw: { headers: Headers } };
}): Promise<string | null> {
  const session: unknown = await getRequestPortalAuth(c).api.getSession({
    headers: c.req.raw.headers,
  });
  if (!isSessionData(session)) return null;
  const access = await resolveActivePortalAccess({
    portalUserId: session.user.id,
    preferredAccessId: session.session.activeAccessId ?? null,
    labScope: null,
  });
  return access?.labOrganizationId ?? null;
}

export const requirePortalAuth = createMiddleware<{ Variables: AuthVariables }>(
  async (c, next) => {
    const portalAuth = getRequestPortalAuth(c);
    const session = await portalAuth.api.getSession({
      headers: c.req.raw.headers,
    });

    if (!session) {
      throw new HTTPException(401, { message: "Unauthorized" });
    }

    c.set("session", requireSessionData(session));
    c.set("authSource", "portal");

    await next();
  },
);

export const requireAuth = createMiddleware<{ Variables: AuthVariables }>(
  async (c, next) => {
    const portalAuth = getRequestPortalAuth(c);

    let authSource: AuthSource = "portal";
    let session = await portalAuth.api.getSession({
      headers: c.req.raw.headers,
    });

    if (!session) {
      authSource = "lab";
      const labAuth = getRequestLabAuth(c);
      session = await labAuth.api.getSession({
        headers: c.req.raw.headers,
      });
    }

    if (!session) {
      throw new HTTPException(401, { message: "Unauthorized" });
    }

    c.set("session", requireSessionData(session));
    c.set("authSource", authSource);

    await next();
  },
);

export type OrgType = "LAB" | "CLIENT";

const requireOrganization = createMiddleware<{
  Variables: AuthVariables;
}>(async (c, next) => {
  const orgStartedAt = performance.now();
  const session = c.get("session");

  if (!session?.session?.activeOrganizationId) {
    throw new HTTPException(400, {
      message: "No active organization. Please select an organization.",
    });
  }

  const activeOrgId = session.session.activeOrganizationId;
  const userId = session.user.id;
  const ssoOrganizationId = session.session.ssoOrganizationId;

  if (ssoOrganizationId && ssoOrganizationId !== activeOrgId) {
    throw forbidden(
      SSO_SESSION_CONFINED,
      "Esta sessão entrou pelo login único de outro laboratório. Saia e entre de novo para acessar este.",
    );
  }

  const result = await orgDb(activeOrgId).transaction((tx) =>
    tx
      .select({
        memberId: memberTable.id,
        memberRole: memberTable.role,
        orgType: organizationTable.type,
        orgStatus: organizationTable.status,
        orgTimeZone: organizationTable.timeZone,
      })
      .from(memberTable)
      .innerJoin(
        organizationTable,
        eq(memberTable.organizationId, organizationTable.id),
      )
      .where(
        and(
          eq(memberTable.userId, userId),
          eq(memberTable.organizationId, activeOrgId),
        ),
      )
      .limit(1),
  );

  const memberInfo = result[0];

  if (!memberInfo) {
    throw new HTTPException(403, {
      message: "Not a member of this organization",
    });
  }

  if (memberInfo.orgStatus === "SUSPENDED") {
    throw new HTTPException(403, {
      message: "Conta suspensa. Fale com o administrador do laboratório.",
    });
  }

  const orgType = orgTypeFromUnknown(memberInfo.orgType);
  const memberRole = roleNameFromUnknown(memberInfo.memberRole);

  const unitScope =
    orgType === "LAB"
      ? await resolveMemberUnitScope({
          organizationId: activeOrgId,
          memberId: memberInfo.memberId,
          memberRole,
          userId,
          requestedScope: c.req.header("x-active-unit-id") ?? null,
        })
      : {
          activeUnitId: null,
          activeUnitName: null,
          accessibleUnitIds: [],
          accessibleUnits: [],
          selectedUnitScope: "unit" as const,
          canAccessAllUnits: false,
          unitRole: null,
        };

  c.set("member", {
    id: memberInfo.memberId,
    role: memberRole,
    organizationId: activeOrgId,
    organizationType: orgType,
    timeZone: resolveLabTimeZone(memberInfo.orgTimeZone),
    userId: userId,
    activeUnitId: unitScope.activeUnitId,
    activeUnitName: unitScope.activeUnitName,
    accessibleUnitIds: unitScope.accessibleUnitIds,
    accessibleUnits: unitScope.accessibleUnits,
    selectedUnitScope: unitScope.selectedUnitScope,
    canAccessAllUnits: unitScope.canAccessAllUnits,
    unitRole: unitScope.unitRole,
  });

  addServerTiming(c, "org", orgStartedAt);

  await next();
});

export function requirePermission(permissions: PermissionCheck) {
  return createMiddleware<{ Variables: AuthVariables }>(async (c, next) => {
    const permStartedAt = performance.now();
    const member = c.get("member");
    const role: RoleName | null = member
      ? getEffectivePermissionRole(member, permissions)
      : c.get("portalAccess")
        ? "client_user"
        : null;

    if (!role || !hasPermissionLocally(role, permissions)) {
      throw new HTTPException(403, {
        message: "Insufficient permissions",
      });
    }

    addServerTiming(c, "perm", permStartedAt, `${c.get("authSource")}-local`);

    try {
      await next();
    } finally {
      applyServerTimingHeader(c);
    }
  });
}

export function requireRole(allowedRoles: RoleName[]) {
  return createMiddleware<{ Variables: AuthVariables }>(async (c, next) => {
    const member = c.get("member");

    if (!allowedRoles.includes(member.role)) {
      throw new HTTPException(403, {
        message: "Insufficient role privileges",
      });
    }

    await next();
  });
}

export function requireOrgType(allowedType: OrgType) {
  return createMiddleware<{ Variables: AuthVariables }>(async (c, next) => {
    const member = c.get("member");

    if (member.organizationType !== allowedType) {
      throw new HTTPException(403, {
        message: `This action requires a ${allowedType} organization`,
      });
    }

    await next();
  });
}

const requireProtected = [requireAuth, requireOrganization] as const;

export const requireLabProtected = [
  requireLabAuth,
  requireOrganization,
] as const;

const requirePortalAccess = createMiddleware<{
  Variables: AuthVariables;
}>(async (c, next) => {
  const session = c.get("session");
  const access = await resolveActivePortalAccess({
    portalUserId: session.user.id,
    preferredAccessId: session.session.activeAccessId ?? null,
    labScope: null,
  });

  if (!access) {
    throw forbidden(
      "portal_access_required",
      "Esta conta não tem acesso ativo a nenhum cliente.",
    );
  }

  c.set("portalAccess", access);
  await next();
});

export const requirePortalProtected = [
  requirePortalAuth,
  requirePortalAccess,
] as const;

export function withPermission(permissions: PermissionCheck) {
  return [...requireProtected, requirePermission(permissions)] as const;
}

export function withLabPermission(permissions: PermissionCheck) {
  return [
    ...requireLabProtected,
    requireOrgType("LAB"),
    requirePermission(permissions),
  ] as const;
}
