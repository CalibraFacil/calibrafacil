import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const activeCustomHostnames = new Set<string>();

vi.mock("@calibra-facil/db", () => {
  const findFirst = async () => {
    const [hostname] = [...activeCustomHostnames];
    return hostname
      ? {
          organizationId: "lab-b",
          hostname,
          isActive: true,
          verifiedAt: new Date("2026-01-01T00:00:00Z"),
        }
      : undefined;
  };
  const systemDb = {
    query: { organizationCustomDomain: { findFirst } },
  };
  return {
    getDb: () => systemDb,
    getSystemDb: () => systemDb,
  };
});

const { createTrustedOrigins } = await import("./auth");

function portalRequest(headers: Record<string, string>, path = "") {
  return new Request(
    `https://api.calibra.example/api/auth/portal/sign-in/magic-link${path}`,
    { method: "POST", headers },
  );
}

beforeEach(() => {
  vi.stubEnv("APP_URL", "https://app.calibra.example");
  vi.stubEnv("PORTAL_APP_URL", "https://portal.calibra.example");
  vi.stubEnv("API_URL", "https://api.calibra.example");
  activeCustomHostnames.clear();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("createTrustedOrigins", () => {
  it.each(["portal", "lab"] as const)(
    "never trusts the origin named in an x-sso-issuer-origin request header (%s)",
    async (surface) => {
      const trustedOrigins = createTrustedOrigins(true, surface);
      const origins = await trustedOrigins(
        portalRequest({ "x-sso-issuer-origin": "https://attacker.example" }),
      );

      expect(origins).not.toContain("https://attacker.example");
      expect(origins).toContain("https://portal.calibra.example");
      expect(origins).toContain("https://app.calibra.example");
    },
  );

  it("trusts an SSO issuer origin only when the server passes it explicitly", async () => {
    const withIssuer = createTrustedOrigins(true, "lab", [
      "https://login.acme.example/realms/acme",
    ]);
    const withoutIssuer = createTrustedOrigins(true, "lab");

    expect(await withIssuer()).toContain("https://login.acme.example");
    expect(await withoutIssuer()).not.toContain("https://login.acme.example");
  });

  it("refuses an explicit issuer origin that is not public https in production", async () => {
    const trustedOrigins = createTrustedOrigins(true, "lab", [
      "http://login.acme.example",
      "https://localhost",
      "https://10.0.0.5",
    ]);
    const origins = await trustedOrigins();

    expect(origins).not.toContain("http://login.acme.example");
    expect(origins).not.toContain("https://localhost");
    expect(origins).not.toContain("https://10.0.0.5");
  });

  it("trusts an active, verified portal custom domain on the portal surface only", async () => {
    activeCustomHostnames.add("portal.lab-b.example");
    const request = () =>
      portalRequest({ origin: "https://portal.lab-b.example" });

    expect(await createTrustedOrigins(true, "portal")(request())).toContain(
      "https://portal.lab-b.example",
    );
    expect(await createTrustedOrigins(true, "lab")(request())).not.toContain(
      "https://portal.lab-b.example",
    );
  });

  it("does not trust an origin that is not an active custom domain", async () => {
    const origins = await createTrustedOrigins(
      true,
      "portal",
    )(portalRequest({ origin: "https://attacker.example" }));

    expect(origins).not.toContain("https://attacker.example");
  });

  it.each(["portal", "lab"] as const)(
    "does not trust the marketing site as a sign-in origin (%s)",
    async (surface) => {
      vi.stubEnv("SITE_URL", "https://www.calibra.example");
      const origins = await createTrustedOrigins(true, surface)();

      expect(origins).not.toContain("https://www.calibra.example");
      expect(origins).toContain("https://app.calibra.example");
    },
  );
});
