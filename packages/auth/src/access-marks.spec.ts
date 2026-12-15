import { describe, expect, it } from "vitest";
import { roles, type RoleName } from "./access";

const ROLE_NAMES = Object.keys(roles).filter(
  (role): role is RoleName => role in roles,
);

type MarkAction =
  | "read"
  | "receive"
  | "distribute"
  | "apply"
  | "close"
  | "report"
  | "export";

function rolesWith(action: MarkAction): RoleName[] {
  return ROLE_NAMES.filter(
    (role) => roles[role].authorize({ mark: [action] }).success,
  );
}

describe("mark permissions", () => {
  it("lets only owners and admins mark a report as lançada, receive, hand out and export", () => {
    for (const action of [
      "report",
      "receive",
      "distribute",
      "export",
    ] as const) {
      expect(rolesWith(action).sort()).toEqual(["admin", "owner"]);
    }
  });

  it("lets technicians apply marks and close only through the spoil rule", () => {
    expect(rolesWith("apply").sort()).toEqual(["admin", "owner", "technician"]);
    expect(rolesWith("close").sort()).toEqual(["admin", "owner", "technician"]);
  });

  it("lets every lab role read marks and no portal user", () => {
    expect(rolesWith("read").sort()).toEqual([
      "admin",
      "member",
      "operator",
      "owner",
      "technician",
    ]);
  });
});
