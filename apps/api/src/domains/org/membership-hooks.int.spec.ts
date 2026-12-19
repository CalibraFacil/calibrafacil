import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@calibra-facil/email-sender", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@calibra-facil/email-sender")>()),
  isPlatformEmailConfigured: () => true,
  sendPlatformEmail: async () => ({ ok: true }),
}));
vi.mock("@calibra-facil/auth", async (importOriginal) => importOriginal());

import { asc, eq } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import {
  authorizedSignatory,
  authorizedSignatoryAuditLog,
  invitation,
  member,
  organizationEventLog,
  user,
} from "@calibra-facil/db/schema";
import { unitEndpoints } from "@calibra-facil/contracts";
import { createLabAccountSetupToken } from "@calibra-facil/auth/lab-access";
import { truncateAll } from "../../../test/integration/db";
import { asApplicationRole } from "../../../test/integration/application-role";
import { seedOrg, type SeededOrg } from "../../../test/integration/seed";
import { signInWithMagicLink } from "../../../test/integration/identity-fixtures";
import { createApiApp } from "../../app";
import { testMethodEngine } from "../../../test/method-engine";

const WEB = "http://localhost:5173";
const PORTAL = "http://localhost:5174";
const ENV = {
  NODE_ENV: "test",
  APP_URL: WEB,
  PORTAL_APP_URL: PORTAL,
  API_URL: "http://localhost:3000",
};
const NOW = new Date("2026-01-01T00:00:00.000Z");
const FUTURE = new Date("2099-01-01T00:00:00.000Z");

type Role = "owner" | "admin" | "technician" | "operator" | "member";

async function addMember(orgId: string, suffix: string, role: Role) {
  const userId = `user-${orgId}-${suffix}`;
  const memberId = `member-${orgId}-${suffix}`;
  const email = `${suffix}@${orgId}.test`;
  await db.insert(user).values({ id: userId, name: `User ${suffix}`, email });
  await db.insert(member).values({
    id: memberId,
    organizationId: orgId,
    userId,
    role,
    createdAt: NOW,
  });
  return { userId, memberId, email };
}

async function signedIn(email: string) {
  const { cookie } = await signInWithMagicLink(email);
  expect(cookie).toContain("lab.session_token=");
  return cookie;
}

function emailOf(org: SeededOrg) {
  return `${org.userId}@lab.test`;
}

function call(
  path: string,
  cookie: string,
  init: { method?: string; body?: unknown; origin?: string } = {},
) {
  const app = createApiApp({ methodEngine: testMethodEngine });
  return asApplicationRole(() =>
    app.request(
      path,
      {
        method: init.method ?? "POST",
        headers: {
          cookie,
          origin: init.origin ?? WEB,
          "content-type": "application/json",
        },
        ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
      },
      ENV,
    ),
  );
}

function changeRole(
  org: SeededOrg,
  cookie: string,
  memberId: string,
  role: Role,
) {
  return call(`/api/units/admin/members/${memberId}/role`, cookie, {
    method: "PATCH",
    body: { role },
  });
}

async function events(orgId: string) {
  return db
    .select({
      action: organizationEventLog.action,
      actorUserId: organizationEventLog.actorUserId,
      entityId: organizationEventLog.entityId,
      details: organizationEventLog.details,
    })
    .from(organizationEventLog)
    .where(eq(organizationEventLog.organizationId, orgId))
    .orderBy(asc(organizationEventLog.id));
}

async function roleOf(memberId: string) {
  const [row] = await db
    .select({ role: member.role })
    .from(member)
    .where(eq(member.id, memberId));
  return row?.role ?? null;
}

async function checkViolation(
  run: () => PromiseLike<unknown>,
): Promise<string> {
  try {
    await run();
  } catch (error) {
    let current: unknown = error;
    for (let depth = 0; depth < 5; depth += 1) {
      if (typeof current !== "object" || current === null) break;
      const constraint: unknown = Reflect.get(current, "constraint_name");
      if (typeof constraint === "string") return constraint;
      current = Reflect.get(current, "cause");
    }
    throw error;
  }
  return "accepted";
}

describe("membership changes go through Better Auth hooks: guarded and audited", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("refuses removing the lab's last calibration approver through Better Auth; the member stays and nothing is recorded", async () => {
    const org = await seedOrg({ orgId: "lab-h", role: "admin" });
    await addMember(org.orgId, "tech", "technician");
    const cookie = await signedIn(emailOf(org));

    const response = await call(
      "/api/auth/lab/organization/remove-member",
      cookie,
      { body: { memberIdOrEmail: org.memberId, organizationId: org.orgId } },
    );

    expect(response.status).toBe(403);
    expect((await response.json()).message).toBe("last_calibration_approver");
    expect(await roleOf(org.memberId)).toBe("admin");
    expect(await events(org.orgId)).toEqual([]);
  });

  it("records who removed whom and revokes the removed person's signatory authorizations", async () => {
    const org = await seedOrg({
      orgId: "lab-h",
      userId: "owner-h",
      role: "owner",
    });
    const tech = await addMember(org.orgId, "tech", "technician");
    const [signatory] = await db
      .insert(authorizedSignatory)
      .values({
        organizationId: org.orgId,
        userId: tech.userId,
        status: "ACTIVE",
        authorizedBy: org.userId,
      })
      .returning({ id: authorizedSignatory.id });
    const cookie = await signedIn(emailOf(org));

    const response = await call(
      "/api/auth/lab/organization/remove-member",
      cookie,
      { body: { memberIdOrEmail: tech.memberId, organizationId: org.orgId } },
    );

    expect(response.status).toBe(200);
    expect(await roleOf(tech.memberId)).toBeNull();
    expect(await events(org.orgId)).toEqual([
      {
        action: "member.removed",
        actorUserId: org.userId,
        entityId: tech.memberId,
        details: { userId: tech.userId, email: tech.email, role: "technician" },
      },
    ]);
    const [revoked] = await db
      .select({ status: authorizedSignatory.status })
      .from(authorizedSignatory)
      .where(eq(authorizedSignatory.id, signatory?.id ?? -1));
    expect(revoked?.status).toBe("REVOKED");
    const audit = await db
      .select({
        action: authorizedSignatoryAuditLog.action,
        performedBy: authorizedSignatoryAuditLog.performedBy,
      })
      .from(authorizedSignatoryAuditLog);
    expect(audit).toEqual([{ action: "revoke", performedBy: org.userId }]);
  });

  it("records an invitation when it is sent and when it is cancelled", async () => {
    const org = await seedOrg({
      orgId: "lab-h",
      userId: "owner-h",
      role: "owner",
    });
    const cookie = await signedIn(emailOf(org));

    const invited = await call(
      "/api/auth/lab/organization/invite-member",
      cookie,
      {
        body: {
          email: "new.person@lab-h.test",
          role: "technician",
          organizationId: org.orgId,
        },
      },
    );
    expect(invited.status).toBe(200);
    const { id: invitationId } = await invited.json();

    const cancelled = await call(
      "/api/auth/lab/organization/cancel-invitation",
      cookie,
      { body: { invitationId } },
    );
    expect(cancelled.status).toBe(200);

    expect(await events(org.orgId)).toEqual([
      {
        action: "member.invited",
        actorUserId: org.userId,
        entityId: invitationId,
        details: { email: "new.person@lab-h.test", role: "technician" },
      },
      {
        action: "member.invitation_cancelled",
        actorUserId: org.userId,
        entityId: invitationId,
        details: { email: "new.person@lab-h.test", role: "technician" },
      },
    ]);
  });

  it("the claim flow accepts the invitation through Better Auth, which records it", async () => {
    const org = await seedOrg({
      orgId: "lab-h",
      userId: "owner-h",
      role: "owner",
    });
    await db.insert(user).values({
      id: "invitee",
      name: "Invitee",
      email: "invitee@lab-h.test",
    });
    await db.insert(invitation).values({
      id: "inv-h",
      organizationId: org.orgId,
      email: "invitee@lab-h.test",
      role: "technician",
      status: "pending",
      expiresAt: FUTURE,
      inviterId: org.userId,
    });
    const minted = await asApplicationRole(() =>
      createLabAccountSetupToken({
        userId: "invitee",
        organizationId: org.orgId,
        invitationId: "inv-h",
        email: "invitee@lab-h.test",
        purpose: "member_invite_claim",
        source: "test",
      }),
    );
    const cookie = await signedIn("invitee@lab-h.test");

    const response = await call(
      `/api/lab-setup/${minted.token}/complete`,
      cookie,
    );

    expect(response.status).toBe(200);
    const [joined] = await db
      .select({ id: member.id, role: member.role })
      .from(member)
      .where(eq(member.userId, "invitee"));
    expect(joined?.role).toBe("technician");
    expect(await events(org.orgId)).toEqual([
      {
        action: "member.invitation_accepted",
        actorUserId: "invitee",
        entityId: joined?.id,
        details: {
          invitationId: "inv-h",
          email: "invitee@lab-h.test",
          role: "technician",
        },
      },
    ]);
  });

  it("REQ-DOM-ADM-001: demoting the only calibration approver is refused with a named error and the role is unchanged", async () => {
    const org = await seedOrg({ orgId: "lab-h", role: "admin" });
    const cookie = await signedIn(emailOf(org));

    const response = await changeRole(org, cookie, org.memberId, "technician");

    expect(response.status).toBe(409);
    expect((await response.json()).code).toBe("LAST_CALIBRATION_APPROVER");
    expect(await roleOf(org.memberId)).toBe("admin");
    expect(await events(org.orgId)).toEqual([]);
  });

  it("REQ-DOM-ADM-002: demoting an approver is allowed when another admin remains, and is recorded once", async () => {
    const org = await seedOrg({ orgId: "lab-h", role: "admin" });
    const other = await addMember(org.orgId, "admin-b", "admin");
    const cookie = await signedIn(emailOf(org));

    const response = await changeRole(
      org,
      cookie,
      other.memberId,
      "technician",
    );

    expect(response.status).toBe(200);
    expect(
      unitEndpoints.updateMemberRole.response.parse(await response.json()),
    ).toEqual({ success: true });
    expect(await roleOf(other.memberId)).toBe("technician");
    expect(await events(org.orgId)).toEqual([
      {
        action: "member.role.updated",
        actorUserId: org.userId,
        entityId: other.memberId,
        details: { before: { role: "admin" }, after: { role: "technician" } },
      },
    ]);
  });

  it("REQ-DOM-ADM-002: demoting the last admin is allowed when an owner (also an approver) remains", async () => {
    const org = await seedOrg({ orgId: "lab-h", role: "owner" });
    const admin = await addMember(org.orgId, "admin-b", "admin");
    const cookie = await signedIn(emailOf(org));

    const response = await changeRole(org, cookie, admin.memberId, "member");

    expect(response.status).toBe(200);
    expect(await roleOf(admin.memberId)).toBe("member");
  });

  it("REQ-DOM-ADM-002: the owner cannot be changed here", async () => {
    const org = await seedOrg({ orgId: "lab-h", role: "owner" });
    const cookie = await signedIn(emailOf(org));

    const response = await changeRole(org, cookie, org.memberId, "admin");

    expect(response.status).toBe(400);
    expect(await roleOf(org.memberId)).toBe("owner");
  });

  it("REQ-MD-UNIT-2: a role change reaches the lab's own member with one event; another lab's member answers 404 and is untouched", async () => {
    const org = await seedOrg({ orgId: "lab-h", role: "admin" });
    const other = await seedOrg({ orgId: "lab-i", role: "admin" });
    const colleague = await addMember(org.orgId, "tech-h", "technician");
    const foreign = await addMember(other.orgId, "tech-i", "technician");
    const cookie = await signedIn(emailOf(org));

    const response = await changeRole(
      org,
      cookie,
      colleague.memberId,
      "operator",
    );

    expect(response.status).toBe(200);
    expect(await roleOf(colleague.memberId)).toBe("operator");
    expect((await events(org.orgId)).map((event) => event.action)).toEqual([
      "member.role.updated",
    ]);

    const cross = await changeRole(org, cookie, foreign.memberId, "operator");

    expect(cross.status).toBe(404);
    expect(await roleOf(foreign.memberId)).toBe("technician");
    expect(await events(other.orgId)).toEqual([]);
  });

  it("the database refuses any member or invitation role outside the laboratory roles, the old portal role included", async () => {
    await seedOrg({ orgId: "lab-h", userId: "owner-h", role: "owner" });
    await db.insert(user).values([
      { id: "person-h", name: "Person", email: "person@lab-h.test" },
      { id: "multi-h", name: "Multi", email: "multi@lab-h.test" },
    ]);

    for (const role of ["client_user", "owner,client_user", "superuser", ""]) {
      expect(
        await checkViolation(() =>
          db.insert(member).values({
            id: `m-${role}`,
            organizationId: "lab-h",
            userId: "person-h",
            role,
            createdAt: FUTURE,
          }),
        ),
        role,
      ).toBe("member_role_known");
      expect(
        await checkViolation(() =>
          db.insert(invitation).values({
            id: `inv-${role}`,
            organizationId: "lab-h",
            email: "person@lab-h.test",
            role,
            status: "pending",
            expiresAt: FUTURE,
            inviterId: "owner-h",
          }),
        ),
        role,
      ).toBe("invitation_role_known");
    }

    await db.insert(member).values({
      id: "m-multi",
      organizationId: "lab-h",
      userId: "multi-h",
      role: "technician,operator",
      createdAt: FUTURE,
    });
    expect(
      await db.select().from(member).where(eq(member.userId, "person-h")),
    ).toEqual([]);
  });
});
