import {
  roleNameFromUnknown,
  PORTAL_ACCESS_ROLES,
  roles,
} from "@calibra-facil/auth/access";
import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { createLabAuth, createPortalAuth } from "@calibra-facil/auth";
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
  /**
   * The active organization's IANA time zone (`organization.time_zone`): pass
   * it to every date helper and formatter that answers for this laboratory.
   * Absent only on hand-built test members (read it with `memberTimeZone`).
   */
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

/**
 * The time zone of the member's laboratory: the one every "today", overdue
 * and formatted date of a request answers in.
 */
export function memberTimeZone(member: Pick<MemberData, "timeZone">): string {
  return resolveLabTimeZone(member.timeZone);
}

type AuthSource = "lab" | "portal";

export interface AuthVariables {
  session: SessionData;
  member: MemberData;
  authSource: AuthSource;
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

/**
 * Resources whose routes filter by the member's unit scope: a member's UNIT role
 * (unit_admin, technician) may raise their effective role for these, because the
 * elevated action can only reach rows of the units they are assigned to.
 *
 * A resource belongs here only while EVERY route that guards on it applies a
 * unit predicate (`buildUnitScopeCondition`, `resolveAccessibleUnitContext`).
 */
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

/**
 * `resource:action` pairs a unit role may elevate on a resource that is NOT unit
 * scoped as a whole.
 *
 * NC, CAPA, proficiency-test, SPC and competence rows are laboratory-wide and
 * their routes carry no unit predicate, so a unit role must not raise the member
 * on them: mapping `unit_admin` to `admin` let a unit administrator verify and
 * close CAPAs, evaluate and approve competences, escalate NCs and close PTs
 * across the laboratory. Only `create` is eligible: it adds a new record (a PT
 * and an SPC chart resolve the caller's accessible unit for it; an SPC reading
 * is bound to a standard of the caller's units) and touches no existing row.
 * Every other action (update, implement, verify, close, evaluate, approve,
 * dispositions, escalate, delete, record results, recalculate) follows the
 * member's ORGANIZATION role alone.
 */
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

/** Requires a lab session (dashboard routes); sets `session` in the context. */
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

/** Requires a portal session (client portal routes); sets `session` in the context. */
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

/** Requires a lab or portal session (portal tried first); sets `session` in the context. */
export const requireAuth = createMiddleware<{ Variables: AuthVariables }>(
  async (c, next) => {
    const portalAuth = getRequestPortalAuth(c);

    // Try portal auth first (portal_session cookie)
    let authSource: AuthSource = "portal";
    let session = await portalAuth.api.getSession({
      headers: c.req.raw.headers,
    });

    // If no portal session, try lab auth (lab_session cookie)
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

/**
 * Requires an active organization; run it after the auth middleware. Sets
 * `member` in the context. Reads the database directly instead of the auth API
 * to avoid cookie conflicts when both lab and portal sessions exist.
 */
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

  // The membership row carries the active organization as its tenant column
  // (a laboratory, or a CLIENT organization for the portal), so that
  // organization is the one the transaction names for row-level security.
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

  // Tenant lifecycle: a suspended organization (status set by the instance
  // operator) is blocked from all authenticated lab access. Free check — the
  // organization row is already joined above.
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

/** Requires the given permissions; run it after `requireAuth` and `requireOrganization`. */
export function requirePermission(permissions: PermissionCheck) {
  return createMiddleware<{ Variables: AuthVariables }>(async (c, next) => {
    const permStartedAt = performance.now();
    const authSource = c.get("authSource");
    const member = c.get("member");

    if (member) {
      const hasPermission = hasPermissionLocally(
        getEffectivePermissionRole(member, permissions),
        permissions,
      );

      if (!hasPermission) {
        throw new HTTPException(403, {
          message: "Insufficient permissions",
        });
      }

      addServerTiming(c, "perm", permStartedAt, `${authSource}-local`);

      try {
        await next();
      } finally {
        applyServerTimingHeader(c);
      }

      return;
    }

    let result: { success?: boolean } | null = null;

    if (authSource === "lab") {
      const labAuth = getRequestLabAuth(c);
      result = await labAuth.api.hasPermission({
        headers: c.req.raw.headers,
        body: { permissions },
      });
    } else if (authSource === "portal") {
      const portalAuth = getRequestPortalAuth(c);
      result = await portalAuth.api.hasPermission({
        headers: c.req.raw.headers,
        body: { permissions },
      });
    } else {
      // Fallback for legacy/misconfigured middleware chains
      const labAuth = getRequestLabAuth(c);
      result = await labAuth.api.hasPermission({
        headers: c.req.raw.headers,
        body: { permissions },
      });
    }

    if (!result?.success) {
      throw new HTTPException(403, {
        message: "Insufficient permissions",
      });
    }

    addServerTiming(c, "perm", permStartedAt, authSource);

    try {
      await next();
    } finally {
      applyServerTimingHeader(c);
    }
  });
}

/** Requires one of the given roles; run it after `requireAuth` and `requireOrganization`. */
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

/**
 * Requires a specific organization type; run it after `requireAuth` and
 * `requireOrganization`. Defense in depth: only LAB organizations reach
 * internal lab routes, regardless of RBAC permissions (ISO/IEC 17025
 * auditability).
 */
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

/** Authentication (lab or portal) plus an active organization. */
const requireProtected = [requireAuth, requireOrganization] as const;

/**
 * Combined middleware for LAB-protected routes.
 * Only accepts lab_session cookies.
 * Requires authentication and active organization.
 */
export const requireLabProtected = [
  requireLabAuth,
  requireOrganization,
] as const;

const requirePortalAccess = createMiddleware<{
  Variables: AuthVariables;
}>(async (c, next) => {
  const member = c.get("member");
  const hasPortalRole = PORTAL_ACCESS_ROLES.some(
    (allowedRole) => allowedRole === member.role,
  );

  if (member.organizationType !== "CLIENT" || !hasPortalRole) {
    throw new HTTPException(403, {
      message: "Portal client access required",
    });
  }

  await next();
});

/**
 * Combined middleware for Portal-protected routes.
 * Only accepts portal_session cookies.
 * Requires authentication, active CLIENT organization, and portal member role.
 */
export const requirePortalProtected = [
  requirePortalAuth,
  requireOrganization,
  requirePortalAccess,
] as const;

/** `requireProtected` plus a permission check. */
export function withPermission(permissions: PermissionCheck) {
  return [...requireProtected, requirePermission(permissions)] as const;
}

/**
 * Create a protected LAB-only route handler with permission check.
 * Uses lab auth only (lab_session cookie) to avoid conflicts with portal sessions.
 * Combines: requireLabAuth + requireOrganization + requireOrgType("LAB") + requirePermission
 *
 * @example
 * app.post("/customers", ...withLabPermission({ client: ["create"] }), handler);
 */
export function withLabPermission(permissions: PermissionCheck) {
  return [
    ...requireLabProtected,
    requireOrgType("LAB"),
    requirePermission(permissions),
  ] as const;
}
