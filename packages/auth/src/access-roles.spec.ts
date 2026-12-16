import { describe, expect, it } from "vitest";
import {
  isRoleName,
  portalPermissions,
  roleLabels,
  roleNameFromUnknown,
  roles,
} from "./access.js";

const LAB_ROLES = ["owner", "admin", "technician", "operator", "member"];

describe("REQ-ROLE-003: member roles are laboratory roles only", () => {
  it("the member roles are exactly the five laboratory roles", () => {
    expect(new Set(Object.keys(roles))).toEqual(new Set(LAB_ROLES));
    expect(new Set(Object.keys(roleLabels))).toEqual(new Set(LAB_ROLES));
  });

  it("the old portal role is not a member role and reads as the least-privileged member", () => {
    expect(isRoleName("client_user")).toBe(false);
    expect(roleNameFromUnknown("client_user")).toBe("member");
  });

  it("the portal permission set is not one of the member roles", () => {
    for (const role of Object.values(roles)) {
      expect(role).not.toBe(portalPermissions);
    }
  });
});

describe("REQ-ROLE-004: the portal permission set", () => {
  it("allows the customer-facing reads and the portal writes", () => {
    expect(
      portalPermissions.authorize({
        equipment: ["read", "create", "update"],
        calibration: ["read"],
        request: ["create", "read"],
        certificate: ["read", "download", "verify"],
        billing: ["read"],
        service: ["read"],
        service_order: ["read"],
      }).success,
    ).toBe(true);
  });

  it.each([
    { calibration: ["approve" as const] },
    { calibration: ["execute" as const] },
    { equipment: ["delete" as const] },
    { request: ["convert" as const] },
    { client: ["read" as const] },
    { client: ["manage_portal" as const] },
    { settings: ["read" as const] },
    { billing: ["update" as const] },
    { financial: ["read" as const] },
    { report: ["read" as const] },
    { audit: ["read" as const] },
    { member: ["create" as const] },
    { invitation: ["create" as const] },
    { organization: ["update" as const] },
  ])("refuses the laboratory action %j", (permission) => {
    expect(portalPermissions.authorize(permission).success).toBe(false);
  });
});
