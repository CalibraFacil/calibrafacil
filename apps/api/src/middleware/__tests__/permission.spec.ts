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

function createMockContext(
  authSource?: "lab" | "portal",
): Context<{ Variables: AuthVariables }> {
  const store = new Map<string, unknown>();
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
