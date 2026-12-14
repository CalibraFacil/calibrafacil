import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildPortalMagicLinkEmailUrl,
  choosePortalOrigin,
  customPortalBaseUrl,
  defaultPortalBaseUrl,
  portalCallbackPath,
  portalInvitationCallbackPath,
} from "./portal-links";

afterEach(() => {
  vi.unstubAllEnvs();
});

const DEFAULT_PORTAL = "https://portal.calibra.example";

describe("choosePortalOrigin", () => {
  it("ignores a requested origin that is not one of the recipient's portals", () => {
    expect(
      choosePortalOrigin({
        recipientPortalBaseUrls: [DEFAULT_PORTAL],
        requestedOrigin: "https://attacker.example",
        defaultPortalBaseUrl: DEFAULT_PORTAL,
      }),
    ).toBe(DEFAULT_PORTAL);
  });

  it("never sends another laboratory's custom domain to a recipient of a different laboratory", () => {
    expect(
      choosePortalOrigin({
        recipientPortalBaseUrls: ["https://portal.lab-a.example"],
        requestedOrigin: "https://portal.lab-b.example",
        defaultPortalBaseUrl: DEFAULT_PORTAL,
      }),
    ).toBe("https://portal.lab-a.example");
  });

  it("uses the recipient's own custom domain when the request came from it", () => {
    expect(
      choosePortalOrigin({
        recipientPortalBaseUrls: [
          "https://portal.lab-a.example",
          "https://portal.lab-b.example",
        ],
        requestedOrigin: "https://portal.lab-b.example",
        defaultPortalBaseUrl: DEFAULT_PORTAL,
      }),
    ).toBe("https://portal.lab-b.example");
  });

  it("keeps the configured default portal when the request came from it", () => {
    expect(
      choosePortalOrigin({
        recipientPortalBaseUrls: ["https://portal.lab-a.example"],
        requestedOrigin: `${DEFAULT_PORTAL}/sign-in`,
        defaultPortalBaseUrl: DEFAULT_PORTAL,
      }),
    ).toBe(DEFAULT_PORTAL);
  });

  it("falls back to the default portal for a recipient of several laboratories with no matching request", () => {
    expect(
      choosePortalOrigin({
        recipientPortalBaseUrls: [
          "https://portal.lab-a.example",
          "https://portal.lab-b.example",
        ],
        requestedOrigin: null,
        defaultPortalBaseUrl: DEFAULT_PORTAL,
      }),
    ).toBe(DEFAULT_PORTAL);
  });

  it("falls back to the default portal when the recipient has no laboratory", () => {
    expect(
      choosePortalOrigin({
        recipientPortalBaseUrls: [],
        requestedOrigin: "https://attacker.example",
        defaultPortalBaseUrl: DEFAULT_PORTAL,
      }),
    ).toBe(DEFAULT_PORTAL);
  });
});

describe("portalCallbackPath", () => {
  const origin = "https://portal.lab-a.example";

  it("keeps the path and query of a callback on the chosen origin", () => {
    expect(
      portalCallbackPath(`${origin}/certificates?page=2#top`, origin),
    ).toBe("/certificates?page=2#top");
  });

  it("keeps a relative path", () => {
    expect(portalCallbackPath("/service-orders/abc", origin)).toBe(
      "/service-orders/abc",
    );
  });

  it.each([
    "https://attacker.example/dashboard",
    "//attacker.example/dashboard",
    "/\\attacker.example",
    "javascript:alert(1)",
    "not a url",
  ])("drops %s and uses the default path", (callbackURL) => {
    expect(portalCallbackPath(callbackURL, origin)).toBe("/");
  });

  it("uses the default path when there is no callback", () => {
    expect(portalCallbackPath(null, origin)).toBe("/");
  });
});

describe("buildPortalMagicLinkEmailUrl", () => {
  it("puts the token on the portal origin and the callback on the same origin", () => {
    const link = new URL(
      buildPortalMagicLinkEmailUrl({
        portalOrigin: "https://portal.lab-a.example",
        token: "tok_123",
        callbackPath: "/dashboard",
      }),
    );

    expect(link.origin).toBe("https://portal.lab-a.example");
    expect(link.pathname).toBe("/magic-link");
    expect(link.searchParams.get("token")).toBe("tok_123");
    expect(link.searchParams.get("callbackURL")).toBe(
      "https://portal.lab-a.example/dashboard",
    );
  });

  it("builds the invitation callback path from the invitation id", () => {
    expect(portalInvitationCallbackPath("inv_1")).toBe(
      "/accept-invite?token=inv_1",
    );
  });
});

describe("defaultPortalBaseUrl", () => {
  it("uses PORTAL_APP_URL without a trailing slash", () => {
    vi.stubEnv("PORTAL_APP_URL", "https://portal.example.com/");
    expect(defaultPortalBaseUrl()).toBe("https://portal.example.com");
  });

  it("derives the portal host from APP_URL when PORTAL_APP_URL is unset", () => {
    vi.stubEnv("PORTAL_APP_URL", "");
    vi.stubEnv("PORTAL_URL", "");
    vi.stubEnv("APP_URL", "https://www.lab.example.com");
    expect(defaultPortalBaseUrl()).toBe("https://portal.lab.example.com");
  });

  it("builds a custom portal base URL on https", () => {
    expect(customPortalBaseUrl("Portal.Lab.Example")).toBe(
      "https://portal.lab.example",
    );
  });
});
