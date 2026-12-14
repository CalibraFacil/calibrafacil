import { describe, expect, it } from "vitest";
import {
  type RoleName,
  INTERNAL_ROLES,
  PORTAL_ACCESS_ROLES,
  isPortalManageableMemberRole,
  isPortalVisibleMemberRole,
} from "./access.js";

const ORACLE_INTERNAL_ROLES: RoleName[] = [
  "member",
  "operator",
  "technician",
  "admin",
  "owner",
];

describe("REQ-ROLE-003: INTERNAL_ROLES and PORTAL_ACCESS_ROLES partition", () => {
  it("INTERNAL_ROLES matches oracle (no client_user)", () => {
    expect([...INTERNAL_ROLES]).toStrictEqual(ORACLE_INTERNAL_ROLES);
  });

  it("client_user is NOT in INTERNAL_ROLES", () => {
    expect(INTERNAL_ROLES).not.toContain("client_user");
  });

  it("PORTAL_ACCESS_ROLES contains exactly [client_user]", () => {
    expect([...PORTAL_ACCESS_ROLES]).toStrictEqual(["client_user"]);
  });

  it("no internal role appears in PORTAL_ACCESS_ROLES", () => {
    for (const role of ORACLE_INTERNAL_ROLES) {
      expect([...PORTAL_ACCESS_ROLES]).not.toContain(role);
    }
  });
});

describe("REQ-ROLE-004: portal access role predicates", () => {
  const portalPredicates = [
    {
      name: "isPortalVisibleMemberRole",
      fn: isPortalVisibleMemberRole,
    },
    {
      name: "isPortalManageableMemberRole",
      fn: isPortalManageableMemberRole,
    },
  ] satisfies Array<{ name: string; fn: (r: string) => boolean }>;

  for (const { name, fn } of portalPredicates) {
    it(`${name}("client_user") === true`, () => {
      expect(fn("client_user")).toBe(true);
    });

    for (const role of ORACLE_INTERNAL_ROLES) {
      it(`${name}("${role}") === false`, () => {
        expect(fn(role)).toBe(false);
      });
    }

    it(`${name}("unknown_role") === false`, () => {
      expect(fn("unknown_role")).toBe(false);
    });

    it(`${name}("") === false`, () => {
      expect(fn("")).toBe(false);
    });
  }
});
