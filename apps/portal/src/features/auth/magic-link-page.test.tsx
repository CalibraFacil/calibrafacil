// @vitest-environment jsdom

import { describe, expect, it } from "vitest";

import { invitationIdOf, magicLinkVerifyUrl } from "./magic-link-page";

describe("magicLinkVerifyUrl", () => {
  const origin = window.location.origin;

  it("sends a failed or expired link to the sign-in notice, keeping where it was going", () => {
    const verify = new URL(
      magicLinkVerifyUrl(
        "tok-123",
        `${origin}/accept-invite?token=inv-1`,
        origin,
      ),
    );

    expect(verify.pathname).toBe("/api/auth/portal/magic-link/verify");
    expect(verify.searchParams.get("token")).toBe("tok-123");
    const errorUrl = new URL(verify.searchParams.get("errorCallbackURL") ?? "");
    expect(errorUrl.origin).toBe(origin);
    expect(errorUrl.pathname).toBe("/sign-in");
    expect(errorUrl.searchParams.get("error")).toBe("magic-link");
    expect(errorUrl.searchParams.get("redirect")).toBe(
      "/accept-invite?token=inv-1",
    );
  });

  it("keeps the sign-in notice plain when the link was going home or nowhere known", () => {
    const verify = new URL(magicLinkVerifyUrl("tok-123", undefined, origin));
    const errorUrl = new URL(verify.searchParams.get("errorCallbackURL") ?? "");

    expect(verify.searchParams.has("callbackURL")).toBe(false);
    expect(errorUrl.searchParams.get("error")).toBe("magic-link");
    expect(errorUrl.searchParams.has("redirect")).toBe(false);
  });
});

describe("invitationIdOf", () => {
  it("reads the invitation an invite link is going to", () => {
    expect(
      invitationIdOf("https://portal.example/accept-invite?token=inv-7"),
    ).toBe("inv-7");
    expect(invitationIdOf("/accept-invite?token=inv-8")).toBe("inv-8");
  });

  it("finds none for other destinations", () => {
    expect(invitationIdOf(undefined)).toBeNull();
    expect(invitationIdOf("/certificates?token=inv-9")).toBeNull();
    expect(invitationIdOf("/accept-invite")).toBeNull();
  });
});
