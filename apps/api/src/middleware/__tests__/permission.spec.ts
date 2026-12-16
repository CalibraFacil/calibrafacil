import type { Context } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthVariables } from "../permission";

const labHasPermission = vi.fn();
const portalHasPermission = vi.fn();

vi.mock("@calibra-facil/auth", () => ({
  createLabAuth: () => ({
    api: {
      hasPermission: labHasPermission,
    },
  }),
  createPortalAuth: () => ({
    api: {
      hasPermission: portalHasPermission,
    },
  }),
}));

const PORTAL_ACCESS = {
  id: 11,
  portalUserId: "portal-user-1",
  labOrganizationId: "lab-1",
  customerId: 7,
  customerGroupId: null,
};

const LAB_MEMBER = {
  id: "member-1",
  role: "owner",
  organizationId: "lab-1",
  userId: "user-1",
  activeUnitId: null,
  activeUnitName: null,
  accessibleUnitIds: [],
  accessibleUnits: [],
  selectedUnitScope: "all",
  canAccessAllUnits: true,
  unitRole: null,
};

function createMockContext(
  authSource?: "lab" | "portal",
  variables: Record<string, unknown> = {},
): Context<{ Variables: AuthVariables }> {
  const store = new Map<string, unknown>(Object.entries(variables));
  if (authSource) {
    store.set("authSource", authSource);
  }

  const context: unknown = {
    req: {
      raw: {
        headers: new Headers(),
      },
    },
    get: (key: string) => store.get(key),
    set: (key: string, value: unknown) => {
      store.set(key, value);
    },
  };

  // oxlint-disable-next-line typescript/consistent-type-assertions
  return context as Context<{ Variables: AuthVariables }>;
}

describe("requirePermission without a resolved membership", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each(["lab", "portal", undefined] as const)(
    "refuses with 403 and never asks Better Auth (auth source %s)",
    async (authSource) => {
      const { requirePermission } = await import("../permission");
      const middleware = requirePermission({ client: ["read"] });
      labHasPermission.mockResolvedValue({ success: true });
      portalHasPermission.mockResolvedValue({ success: true });
      const next = vi.fn();

      await expect(
        middleware(createMockContext(authSource), next),
      ).rejects.toMatchObject({ status: 403 });

      expect(labHasPermission).not.toHaveBeenCalled();
      expect(portalHasPermission).not.toHaveBeenCalled();
      expect(next).not.toHaveBeenCalled();
    },
    15_000,
  );
});

describe("requirePermission is laboratory-only", () => {
  it("refuses a portal session that carries a portal access but no membership", async () => {
    const { requirePermission } = await import("../permission");
    const next = vi.fn();

    await expect(
      requirePermission({ equipment: ["read"] })(
        createMockContext("portal", { portalAccess: PORTAL_ACCESS }),
        next,
      ),
    ).rejects.toMatchObject({ status: 403 });
    expect(next).not.toHaveBeenCalled();
  });
});

describe("requirePortalPermission", () => {
  it("lets a portal session with an active access through for a portal action", async () => {
    const { requirePortalPermission } = await import("../permission");
    const next = vi.fn(async () => undefined);

    await requirePortalPermission({ equipment: ["read"] })(
      createMockContext("portal", { portalAccess: PORTAL_ACCESS }),
      next,
    );
    expect(next).toHaveBeenCalledTimes(1);
  });

  it.each([
    { calibration: ["approve" as const] },
    { request: ["convert" as const] },
    { client: ["manage_portal" as const] },
    { settings: ["read" as const] },
    { financial: ["read" as const] },
    { member: ["create" as const] },
  ])(
    "refuses the laboratory action %j to a portal session",
    async (permission) => {
      const { requirePortalPermission } = await import("../permission");
      const next = vi.fn();

      await expect(
        requirePortalPermission(permission)(
          createMockContext("portal", { portalAccess: PORTAL_ACCESS }),
          next,
        ),
      ).rejects.toMatchObject({ status: 403 });
      expect(next).not.toHaveBeenCalled();
    },
  );

  it("refuses a portal session without an active access", async () => {
    const { requirePortalPermission } = await import("../permission");
    const next = vi.fn();

    await expect(
      requirePortalPermission({ equipment: ["read"] })(
        createMockContext("portal"),
        next,
      ),
    ).rejects.toMatchObject({ status: 403 });
    expect(next).not.toHaveBeenCalled();
  });

  it("refuses a laboratory session, even an owner's", async () => {
    const { requirePortalPermission } = await import("../permission");
    const next = vi.fn();

    await expect(
      requirePortalPermission({ equipment: ["read"] })(
        createMockContext("lab", {
          member: LAB_MEMBER,
          portalAccess: PORTAL_ACCESS,
        }),
        next,
      ),
    ).rejects.toMatchObject({ status: 403 });
    expect(next).not.toHaveBeenCalled();
  });
});
