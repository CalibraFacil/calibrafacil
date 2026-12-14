import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import { invitation, member, organization } from "@calibra-facil/db/schema";
import { createLabAuth } from "@calibra-facil/auth";
import { truncateAll } from "../../../test/integration/db";
import { asApplicationRole } from "../../../test/integration/application-role";
import {
  FUTURE,
  seedLab,
  seedMember,
  seedUser,
  sessionRowFor,
  signInWithMagicLink,
} from "../../../test/integration/identity-fixtures";

vi.mock("@calibra-facil/auth", async (importOriginal) => importOriginal());

type Api = ReturnType<typeof createLabAuth>["api"];

async function snapshotOfB() {
  const [org] = await db
    .select()
    .from(organization)
    .where(eq(organization.id, "lab-b"));
  const members = await db
    .select()
    .from(member)
    .where(eq(member.organizationId, "lab-b"))
    .orderBy(member.id);
  const invitations = await db
    .select()
    .from(invitation)
    .where(eq(invitation.organizationId, "lab-b"))
    .orderBy(invitation.id);
  return { org, members, invitations };
}

async function refused(call: (api: Api) => Promise<unknown>, reason?: RegExp) {
  const failure = await asApplicationRole(() => call(createLabAuth().api)).then(
    () => null,
    (error: unknown) => error,
  );
  expect(failure, "the call was accepted").not.toBeNull();
  const status =
    failure && typeof failure === "object"
      ? Reflect.get(failure, "statusCode")
      : undefined;
  expect(status, String(failure)).toBeGreaterThanOrEqual(400);
  expect(status, String(failure)).toBeLessThan(500);
  if (reason)
    expect(String(Reflect.get(failure ?? {}, "message"))).toMatch(reason);
}

describe("Better Auth organization plugin: a lab-A owner against lab B (Q40)", () => {
  let headers: Headers;

  beforeEach(async () => {
    await truncateAll();
    const a1 = await seedUser("a1");
    const a2 = await seedUser("a2");
    const b1 = await seedUser("b1");
    const b2 = await seedUser("b2");
    await seedLab("lab-a");
    await seedLab("lab-b");
    await seedMember("lab-a", a1.id, new Date("2021-01-01"), "owner");
    await seedMember("lab-a", a2.id, new Date("2021-02-01"), "owner");
    await seedMember("lab-b", b1.id, new Date("2021-01-01"), "owner");
    await seedMember("lab-b", b2.id, new Date("2021-02-01"), "member");
    for (const [id, email] of [
      ["inv-b-1", "invitee1@b.test"],
      ["inv-b-2", a1.email],
    ] as const) {
      await db.insert(invitation).values({
        id,
        organizationId: "lab-b",
        email,
        role: "member",
        status: "pending",
        expiresAt: FUTURE,
        inviterId: b1.id,
      });
    }
    const signedIn = await signInWithMagicLink(a1.email);
    headers = new Headers({ cookie: signedIn.cookie });
    expect((await sessionRowFor(a1.id))?.activeOrganizationId).toBe("lab-a");
  });

  it("REQ-Q40-1: list-members, get-full-organization and list-invitations answer for lab A and are refused for lab B", async () => {
    const before = await snapshotOfB();

    const own = await asApplicationRole(async () => {
      const api = createLabAuth().api;
      return {
        members: await api.listMembers({
          query: { organizationId: "lab-a" },
          headers,
        }),
        full: await api.getFullOrganization({
          query: { organizationId: "lab-a" },
          headers,
        }),
      };
    });
    expect(own.members.members.map((row) => row.organizationId)).toEqual([
      "lab-a",
      "lab-a",
    ]);
    expect(own.full?.id).toBe("lab-a");

    await refused((api) =>
      api.listMembers({ query: { organizationId: "lab-b" }, headers }),
    );
    await refused((api) =>
      api.getFullOrganization({ query: { organizationId: "lab-b" }, headers }),
    );
    await refused((api) =>
      api.listInvitations({ query: { organizationId: "lab-b" }, headers }),
    );
    expect(await snapshotOfB()).toEqual(before);
  });

  it("REQ-Q40-2: create, get, accept and cancel invitation against lab B are refused; B's invitations are untouched and none appears", async () => {
    const before = await snapshotOfB();

    await refused((api) =>
      api.createInvitation({
        body: {
          email: "intruder@a.test",
          role: "admin",
          organizationId: "lab-b",
        },
        headers,
      }),
    );
    await refused((api) =>
      api.getInvitation({ query: { id: "inv-b-1" }, headers }),
    );
    await refused((api) =>
      api.acceptInvitation({ body: { invitationId: "inv-b-1" }, headers }),
    );
    await refused((api) =>
      api.cancelInvitation({ body: { invitationId: "inv-b-1" }, headers }),
    );
    await refused((api) =>
      api.cancelInvitation({ body: { invitationId: "inv-b-2" }, headers }),
    );

    expect(await snapshotOfB()).toEqual(before);
    expect(
      (await snapshotOfB()).members.map((row) => row.userId).toSorted(),
    ).toEqual(["b1", "b2"]);
  });

  it("REQ-Q40-3: update-member-role and remove-member against lab B's members are refused, also through the member id alone", async () => {
    const before = await snapshotOfB();
    const bOwnerMemberId = "m-lab-b-b1";
    const bMemberId = "m-lab-b-b2";

    await refused((api) =>
      api.updateMemberRole({
        body: { memberId: bMemberId, role: "admin", organizationId: "lab-b" },
        headers,
      }),
    );
    await refused((api) =>
      api.removeMember({
        body: { memberIdOrEmail: bMemberId, organizationId: "lab-b" },
        headers,
      }),
    );
    const orgCheck = /Member not found/;
    await refused(
      (api) =>
        api.removeMember({
          body: { memberIdOrEmail: bOwnerMemberId, organizationId: "lab-a" },
          headers,
        }),
      orgCheck,
    );
    await refused(
      (api) =>
        api.removeMember({
          body: { memberIdOrEmail: bOwnerMemberId },
          headers,
        }),
      orgCheck,
    );
    await refused(
      (api) =>
        api.removeMember({
          body: { memberIdOrEmail: bMemberId, organizationId: "lab-a" },
          headers,
        }),
      orgCheck,
    );
    const updateOrgCheck = /not allowed to update this member/;
    await refused(
      (api) =>
        api.updateMemberRole({
          body: {
            memberId: bOwnerMemberId,
            role: "member",
            organizationId: "lab-a",
          },
          headers,
        }),
      updateOrgCheck,
    );
    await refused(
      (api) =>
        api.updateMemberRole({
          body: { memberId: bMemberId, role: "admin" },
          headers,
        }),
      updateOrgCheck,
    );
    await refused((api) =>
      api.removeMember({
        body: { memberIdOrEmail: "b2@lab.test", organizationId: "lab-a" },
        headers,
      }),
    );

    expect(await snapshotOfB()).toEqual(before);
    expect(
      (await db.select().from(member).where(eq(member.organizationId, "lab-a")))
        .length,
    ).toBe(2);
  });

  it("REQ-Q40-4: update-organization against lab B is refused and B's profile is unchanged", async () => {
    const before = await snapshotOfB();

    await refused((api) =>
      api.updateOrganization({
        body: { data: { name: "Hijacked" }, organizationId: "lab-b" },
        headers,
      }),
    );

    expect(await snapshotOfB()).toEqual(before);
    await asApplicationRole(() =>
      createLabAuth().api.updateOrganization({
        body: { data: { name: "Lab A renamed" }, organizationId: "lab-a" },
        headers,
      }),
    );
    const [renamed] = await db
      .select({ name: organization.name })
      .from(organization)
      .where(eq(organization.id, "lab-a"));
    expect(renamed?.name).toBe("Lab A renamed");
  });
});
