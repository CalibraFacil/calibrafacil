import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@calibra-facil/db";
import { forOrg } from "@calibra-facil/db/for-org";
import {
  account,
  customer,
  customerGroup,
  customerPortalAccess,
  invitation,
  member,
  notification,
  passkey,
  portalInvitation,
  portalUser,
  session as sessionTable,
  user,
} from "@calibra-facil/db/schema";
import { asc, eq, sql } from "drizzle-orm";
import { truncateAll } from "../../../test/integration/db";
import { asApplicationRole } from "../../../test/integration/application-role";
import {
  seedLab,
  seedMember,
  seedUser,
} from "../../../test/integration/identity-fixtures";
import {
  portalIdentityDryRun,
  portalIdentityMigrationStatements,
} from "./portal-identity-dry-run";

const NOW = new Date("2026-01-01T00:00:00.000Z");
const FUTURE = new Date("2099-01-01T00:00:00.000Z");
const SHARED_PORTAL_ID = `pu_${await md5("staff-cust:portal")}`;

async function md5(value: string) {
  const { createHash } = await import("node:crypto");
  return createHash("md5").update(value).digest("hex");
}

async function migrate() {
  const statements = portalIdentityMigrationStatements();
  await db.transaction(async (tx) => {
    for (const statement of statements) await tx.execute(sql.raw(statement));
  });
}

async function seedWorld() {
  await seedLab("lab-a");
  await seedLab("lab-b");
  await seedLab("client-a1", "CLIENT");
  await seedLab("client-b1", "CLIENT");
  await seedUser("service", "service@calibrafacil.invalid");
  await seedUser("cust-only", "Cust.Only@Client.test");
  await seedUser("staff-cust", "staff.cust@lab-a.test");
  await seedUser("inviter", "inviter@lab-a.test");
  const [customerA1] = await db
    .insert(customer)
    .values({
      name: "Cliente A1",
      labOrganizationId: "lab-a",
      authOrganizationId: "client-a1",
    })
    .returning({ id: customer.id });
  const [groupB1] = await db
    .insert(customerGroup)
    .values({
      name: "Rede B1",
      labOrganizationId: "lab-b",
      authOrganizationId: "client-b1",
    })
    .returning({ id: customerGroup.id });
  await seedMember("client-a1", "service", NOW, "owner");
  await seedMember("client-b1", "service", NOW, "owner");
  await seedMember("client-a1", "cust-only", NOW, "client_user");
  await seedMember("client-b1", "cust-only", NOW, "client_user");
  await seedMember("client-a1", "staff-cust", NOW, "client_user");
  await seedMember("lab-a", "staff-cust", NOW, "admin");
  await seedMember("lab-a", "inviter", NOW, "owner");
  await db.insert(invitation).values([
    {
      id: "inv-portal-pending",
      organizationId: "client-a1",
      email: "New.Contact@Client.test",
      role: "client_user",
      status: "pending",
      expiresAt: FUTURE,
      inviterId: "service",
    },
    {
      id: "inv-portal-accepted",
      organizationId: "client-a1",
      email: "old@client.test",
      role: "client_user",
      status: "accepted",
      expiresAt: FUTURE,
      inviterId: "service",
    },
    {
      id: "inv-lab-pending",
      organizationId: "lab-a",
      email: "tech@lab-a.test",
      role: "technician",
      status: "pending",
      expiresAt: FUTURE,
      inviterId: "inviter",
    },
  ]);
  const message = { type: "JOB_APPROVED" as const, title: "t", message: "m" };
  await db.insert(notification).values([
    { ...message, recipientUserId: "cust-only", organizationId: "client-a1" },
    { ...message, recipientUserId: "staff-cust", organizationId: "client-a1" },
    { ...message, recipientUserId: "staff-cust", organizationId: "lab-a" },
  ]);
  await db.insert(sessionTable).values({
    id: "lab-session-of-cust-only",
    token: "tok-cust-only",
    userId: "cust-only",
    expiresAt: FUTURE,
    createdAt: NOW,
    updatedAt: NOW,
  });
  return { customerA1: customerA1?.id ?? -1, groupB1: groupB1?.id ?? -1 };
}

describe("portal identity migration: every portal user, membership and invitation moves, counted", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("moves people, accesses, pending invitations and notifications, with a separate identity for staff who are also customers", async () => {
    const { customerA1, groupB1 } = await seedWorld();

    await migrate();

    expect(
      await db
        .select({ id: portalUser.id, email: portalUser.email })
        .from(portalUser)
        .orderBy(asc(portalUser.email)),
    ).toEqual([
      { id: "cust-only", email: "cust.only@client.test" },
      { id: SHARED_PORTAL_ID, email: "staff.cust@lab-a.test" },
    ]);

    const actors = Object.fromEntries(
      (await db.select({ id: user.id, email: user.email }).from(user)).map(
        (row) => [row.id, row.email],
      ),
    );
    expect(actors["cust-only"]).toBe("cust-only@portal-actor.invalid");
    expect(actors["staff-cust"]).toBe("staff.cust@lab-a.test");
    expect(actors[SHARED_PORTAL_ID]).toBe(
      `${SHARED_PORTAL_ID}@portal-actor.invalid`,
    );

    const accesses = await db
      .select({
        lab: customerPortalAccess.labOrganizationId,
        customerId: customerPortalAccess.customerId,
        groupId: customerPortalAccess.customerGroupId,
        portalUserId: customerPortalAccess.portalUserId,
        status: customerPortalAccess.status,
      })
      .from(customerPortalAccess)
      .orderBy(
        asc(customerPortalAccess.portalUserId),
        asc(customerPortalAccess.labOrganizationId),
      );
    expect(accesses).toEqual([
      {
        lab: "lab-a",
        customerId: customerA1,
        groupId: null,
        portalUserId: "cust-only",
        status: "active",
      },
      {
        lab: "lab-b",
        customerId: null,
        groupId: groupB1,
        portalUserId: "cust-only",
        status: "active",
      },
      {
        lab: "lab-a",
        customerId: customerA1,
        groupId: null,
        portalUserId: SHARED_PORTAL_ID,
        status: "active",
      },
    ]);

    expect(
      await db
        .select({
          id: portalInvitation.id,
          lab: portalInvitation.labOrganizationId,
          customerId: portalInvitation.customerId,
          email: portalInvitation.email,
          status: portalInvitation.status,
        })
        .from(portalInvitation),
    ).toEqual([
      {
        id: "inv-portal-pending",
        lab: "lab-a",
        customerId: customerA1,
        email: "new.contact@client.test",
        status: "pending",
      },
    ]);

    expect(
      await db
        .select({
          recipient: notification.recipientUserId,
          organizationId: notification.organizationId,
        })
        .from(notification)
        .orderBy(asc(notification.id)),
    ).toEqual([
      { recipient: "cust-only", organizationId: "lab-a" },
      { recipient: SHARED_PORTAL_ID, organizationId: "lab-a" },
      { recipient: "staff-cust", organizationId: "lab-a" },
    ]);

    expect(
      await db
        .select({ id: sessionTable.id })
        .from(sessionTable)
        .where(eq(sessionTable.userId, "cust-only")),
    ).toEqual([]);
  });

  it("the dry run reports the same counts and writes nothing", async () => {
    await seedWorld();

    const report = await portalIdentityDryRun();

    expect(report.error).toBeNull();
    expect(report.before).toEqual({
      people: 2,
      memberships: 3,
      invitations: 1,
      notifications: 2,
    });
    expect(report.after).toMatchObject({
      portal_users: 2,
      accesses: 3,
      invitations: 1,
      notifications_left: 0,
      shared_people: 1,
    });
    expect(await db.select().from(portalUser)).toEqual([]);
    expect(await db.select().from(customerPortalAccess)).toEqual([]);
    const [still] = await db
      .select({ email: user.email })
      .from(user)
      .where(eq(user.id, "cust-only"));
    expect(still?.email).toBe("Cust.Only@Client.test");
  });
});

describe("the actor row of a portal user can never sign in on the laboratory side", () => {
  beforeEach(async () => {
    await truncateAll();
    await seedWorld();
    await migrate();
  });

  it.each([
    [
      "account",
      () =>
        db.insert(account).values({
          id: "acc-x",
          accountId: "x",
          providerId: "credential",
          userId: "cust-only",
          createdAt: NOW,
          updatedAt: NOW,
        }),
    ],
    [
      "passkey",
      () =>
        db.insert(passkey).values({
          id: "pk-x",
          publicKey: "k",
          userId: SHARED_PORTAL_ID,
          credentialID: "c",
          counter: 0,
          deviceType: "singleDevice",
          backedUp: false,
        }),
    ],
    [
      "session",
      () =>
        db.insert(sessionTable).values({
          id: "s-x",
          token: "t-x",
          userId: "cust-only",
          expiresAt: FUTURE,
          createdAt: NOW,
          updatedAt: NOW,
        }),
    ],
    [
      "member",
      () =>
        db.insert(member).values({
          id: "m-x",
          organizationId: "lab-b",
          userId: SHARED_PORTAL_ID,
          role: "member",
          createdAt: NOW,
        }),
    ],
    [
      "e-mail change",
      () =>
        db
          .update(user)
          .set({ email: "cust.only@client.test" })
          .where(eq(user.id, "cust-only")),
    ],
  ])("refuses a %s for it", async (_kind, write) => {
    await expect(write()).rejects.toMatchObject({
      cause: expect.objectContaining({ code: "CF002" }),
    });
  });

  it("leaves the staff identity of the same person untouched (control)", async () => {
    await db.insert(sessionTable).values({
      id: "s-staff",
      token: "t-staff",
      userId: "staff-cust",
      expiresAt: FUTURE,
      createdAt: NOW,
      updatedAt: NOW,
    });
    expect(
      await db
        .select()
        .from(sessionTable)
        .where(eq(sessionTable.id, "s-staff")),
    ).toHaveLength(1);
  });
});

describe("customer portal accesses and invitations are isolated per laboratory", () => {
  beforeEach(async () => {
    await truncateAll();
    await seedWorld();
    await migrate();
  });

  it("each laboratory reads only its own rows", async () => {
    const seen = async (lab: string) =>
      asApplicationRole(() =>
        forOrg(db, lab).transaction(async (tx) => ({
          accesses: (
            await tx
              .select({ lab: customerPortalAccess.labOrganizationId })
              .from(customerPortalAccess)
          ).map((row) => row.lab),
          invitations: (
            await tx
              .select({ lab: portalInvitation.labOrganizationId })
              .from(portalInvitation)
          ).map((row) => row.lab),
        })),
      );
    expect(await seen("lab-a")).toEqual({
      accesses: ["lab-a", "lab-a"],
      invitations: ["lab-a"],
    });
    expect(await seen("lab-b")).toEqual({
      accesses: ["lab-b"],
      invitations: [],
    });
  });

  it("a laboratory cannot write an access row for another laboratory", async () => {
    const [someone] = await db
      .select({ id: portalUser.id })
      .from(portalUser)
      .limit(1);
    const [groupB1] = await db
      .select({ id: customerGroup.id })
      .from(customerGroup);
    await expect(
      asApplicationRole(() =>
        forOrg(db, "lab-a").transaction((tx) =>
          tx.insert(customerPortalAccess).values({
            labOrganizationId: "lab-b",
            customerGroupId: groupB1?.id,
            portalUserId: someone?.id ?? "",
          }),
        ),
      ),
    ).rejects.toThrow();
  });
});
