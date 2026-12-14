import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@calibra-facil/db", () => ({
  getDb: () => ({}),
  getSystemDb: () => ({}),
}));

const { createLabAuth, createPortalAuth } = await import("./auth");
const { CLIENT_ADDRESS_HEADER } = await import("./auth-surfaces");

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("BETTER_AUTH_SECRET", "x".repeat(40));
  vi.stubEnv("APP_URL", "https://app.calibra.example");
  vi.stubEnv("PORTAL_APP_URL", "https://portal.calibra.example");
  vi.stubEnv("API_URL", "https://api.calibra.example");
  vi.stubEnv("AUTH_COOKIE_DOMAIN", ".calibra.example");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Better Auth instances", () => {
  it.each([
    ["lab", () => createLabAuth().options, "session", "verification", "lab-1"],
    [
      "portal",
      () => createPortalAuth().options,
      "portalSession",
      "portalVerification",
      "portal-1",
    ],
  ] as const)(
    "keep the %s sessions and sign-in tokens in a store of their own",
    (_surface, options, sessionModel, verificationModel, version) => {
      const resolved = options();
      expect(resolved.session?.modelName).toBe(sessionModel);
      expect(resolved.verification?.modelName).toBe(verificationModel);
      expect(resolved.session?.cookieCache?.version).toBe(version);
    },
  );

  it.each([
    ["lab", () => createLabAuth().options],
    ["portal", () => createPortalAuth().options],
  ] as const)(
    "set SameSite=Lax even across subdomains and read the client address the API resolved (%s)",
    (_surface, options) => {
      const resolved = options();
      expect(resolved.advanced?.crossSubDomainCookies?.enabled).toBe(true);
      expect(resolved.advanced?.defaultCookieAttributes?.sameSite).toBe("lax");
      expect(resolved.advanced?.ipAddress?.ipAddressHeaders).toEqual([
        CLIENT_ADDRESS_HEADER,
      ]);
      expect(resolved.emailAndPassword?.enabled).toBe(false);
    },
  );
});
