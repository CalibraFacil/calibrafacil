import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@calibra-facil/db";
import { forOrg } from "@calibra-facil/db/for-org";
import {
  account,
  customer,
  customerGroup,
  customerPortalAccess,
  member,
  passkey,
  portalInvitation,
  portalUser,
  session as sessionTable,
  user,
} from "@calibra-facil/db/schema";
import { eq } from "drizzle-orm";
import { truncateAll } from "../../../test/integration/db";
import { asApplicationRole } from "../../../test/integration/application-role";
import {
  seedLab,
  seedMember,
  seedPortalAccess,
  seedPortalInvitation,
  seedPortalUser,
  seedUser,
} from "../../../test/integration/identity-fixtures";

const NOW = new Date("2026-01-01T00:00:00.000Z");
const FUTURE = new Date("2099-01-01T00:00:00.000Z");
const SHARED_PORTAL_ID = "portal-staff-cust";

async function seedWorld() {
  await seedLab("lab-a");
  await seedLab("lab-b");
  await seedUser("staff-cust", "staff.cust@lab-a.test");
  await seedUser("inviter", "inviter@lab-a.test");
  await seedMember("lab-a", "staff-cust", NOW, "admin");
  await seedMember("lab-a", "inviter", NOW, "owner");
  await seedPortalUser("cust-only", "Cust.Only@Client.test");
  await seedPortalUser(SHARED_PORTAL_ID, "staff.cust@lab-a.test");
  const [customerA1] = await db
    .insert(customer)
    .values({ name: "Cliente A1", labOrganizationId: "lab-a" })
    .returning({ id: customer.id });
  const [groupB1] = await db
    .insert(customerGroup)
    .values({ name: "Rede B1", labOrganizationId: "lab-b" })
    .returning({ id: customerGroup.id });
  await seedPortalAccess({
    labOrganizationId: "lab-a",
    portalUserId: "cust-only",
    customerId: customerA1?.id,
  });
  await seedPortalAccess({
    labOrganizationId: "lab-a",
    portalUserId: SHARED_PORTAL_ID,
    customerId: customerA1?.id,
  });
  await seedPortalAccess({
    labOrganizationId: "lab-b",
    portalUserId: "cust-only",
    customerGroupId: groupB1?.id,
  });
  await seedPortalInvitation({
    id: "inv-portal-pending",
    labOrganizationId: "lab-a",
    email: "new.contact@client.test",
    invitedByUserId: "inviter",
    customerId: customerA1?.id,
  });
}

describe("the actor row of a portal user can never sign in on the laboratory side", () => {
  beforeEach(async () => {
    await truncateAll();
    await seedWorld();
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
