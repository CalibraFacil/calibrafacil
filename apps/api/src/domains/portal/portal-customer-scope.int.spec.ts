import { beforeEach, describe, expect, it } from "vitest";
import { truncateAll } from "../../../test/integration/db";
import {
  seedPortalContext,
  seedPortalGroup,
} from "../../../test/integration/seed";
import { seedAccessFor } from "../../../test/integration/portal-world";
import { resolvePortalCustomerScope } from "./portal-customer-scope";

beforeEach(async () => {
  await truncateAll();
});

describe("resolvePortalCustomerScope", () => {
  it("REQ-PCS-1: resolves a branch customer to single mode, with and without a host laboratory", async () => {
    const ctx = await seedPortalContext({ customerName: "Filial A" });
    const access = await seedAccessFor({
      portalUserId: ctx.portalUserId,
      labOrganizationId: ctx.labOrgId,
      customerId: ctx.customerId,
    });

    const onHost = await resolvePortalCustomerScope({
      access,
      labScope: ctx.labOrgId,
    });
    expect(onHost).toMatchObject({
      mode: "single",
      groupId: null,
      customerIds: [ctx.customerId],
      labOrganizationId: ctx.labOrgId,
    });
    expect(onHost?.customerById.get(ctx.customerId)?.name).toBe("Filial A");

    const defaultHost = await resolvePortalCustomerScope({
      access,
      labScope: null,
    });
    expect(defaultHost?.mode).toBe("single");
    expect(defaultHost?.customerIds).toEqual([ctx.customerId]);
  });

  it("REQ-PCS-2: fans a group out to its own laboratory's branches, never a mis-assigned one, and an empty group is an empty scope", async () => {
    const ctx = await seedPortalContext();
    const elsewhere = await seedPortalContext({
      labOrgId: "portal-lab-elsewhere",
      clientOrgId: "portal-client-elsewhere",
    });
    const group = await seedPortalGroup({
      labOrgId: ctx.labOrgId,
      branches: [
        { name: "Unidade Norte" },
        { name: "Unidade Sul" },
        { name: "Unidade Alheia", labOrgId: elsewhere.labOrgId },
      ],
    });
    const [north, south, misAssigned] = group.branches;
    const access = await seedAccessFor({
      portalUserId: group.groupUserId,
      labOrganizationId: ctx.labOrgId,
      customerGroupId: group.groupId,
    });

    const scope = await resolvePortalCustomerScope({
      access,
      labScope: ctx.labOrgId,
    });

    expect(scope).toMatchObject({
      mode: "group",
      groupId: group.groupId,
      labOrganizationId: ctx.labOrgId,
    });
    expect(scope?.customerIds.toSorted()).toEqual(
      [north?.customerId, south?.customerId].toSorted(),
    );
    expect(scope?.customerIds).not.toContain(misAssigned?.customerId);
    expect(scope?.customerById.get(south?.customerId ?? 0)?.name).toBe(
      "Unidade Sul",
    );

    const empty = await seedPortalGroup({
      labOrgId: ctx.labOrgId,
      groupOrgId: "portal-group-empty",
      groupUserId: "portal-group-empty-user",
      branches: [],
    });
    const emptyAccess = await seedAccessFor({
      portalUserId: empty.groupUserId,
      labOrganizationId: ctx.labOrgId,
      customerGroupId: empty.groupId,
    });
    const emptyScope = await resolvePortalCustomerScope({
      access: emptyAccess,
      labScope: ctx.labOrgId,
    });
    expect(emptyScope?.mode).toBe("group");
    expect(emptyScope?.customerIds).toEqual([]);
  });

  it("REQ-PCS-3: resolves null on another laboratory's host and for an access whose customer or group belongs to another laboratory", async () => {
    const ctx = await seedPortalContext();
    const elsewhere = await seedPortalContext({
      labOrgId: "portal-lab-elsewhere",
      clientOrgId: "portal-client-elsewhere",
    });
    const group = await seedPortalGroup({
      labOrgId: ctx.labOrgId,
      branches: [{ name: "Unidade Norte" }],
    });
    const customerAccess = await seedAccessFor({
      portalUserId: ctx.portalUserId,
      labOrganizationId: ctx.labOrgId,
      customerId: ctx.customerId,
    });
    const groupAccess = await seedAccessFor({
      portalUserId: group.groupUserId,
      labOrganizationId: ctx.labOrgId,
      customerGroupId: group.groupId,
    });

    expect(
      await resolvePortalCustomerScope({
        access: customerAccess,
        labScope: "portal-lab-other-host",
      }),
    ).toBeNull();
    expect(
      await resolvePortalCustomerScope({
        access: groupAccess,
        labScope: "portal-lab-other-host",
      }),
    ).toBeNull();

    const misBoundCustomer = await seedAccessFor({
      portalUserId: ctx.portalUserId,
      labOrganizationId: ctx.labOrgId,
      customerId: elsewhere.customerId,
    });
    expect(
      await resolvePortalCustomerScope({
        access: misBoundCustomer,
        labScope: null,
      }),
    ).toBeNull();
    expect(
      await resolvePortalCustomerScope({
        access: misBoundCustomer,
        labScope: ctx.labOrgId,
      }),
    ).toBeNull();

    const misBoundGroup = await seedAccessFor({
      portalUserId: elsewhere.portalUserId,
      labOrganizationId: elsewhere.labOrgId,
      customerGroupId: group.groupId,
    });
    const misBoundGroupScope = await resolvePortalCustomerScope({
      access: misBoundGroup,
      labScope: null,
    });
    expect(misBoundGroupScope?.customerIds ?? []).toEqual([]);
  });
});
