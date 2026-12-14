import { beforeAll, describe, expect, it } from "vitest";

let authClientModule: typeof import("./auth-client");

beforeAll(async () => {
  const fetchStub: typeof fetch = async () => {
    return new Response("{}", {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };
  globalThis.fetch = fetchStub;
  authClientModule = await import("./auth-client");
});

describe("SEC-09 password-reset client bindings", () => {
  it("REQ-PWDLESS-001: the lab client module no longer exposes any password-reset/change method", () => {
    expect("requestPasswordReset" in authClientModule).toBe(false);
    expect("resetPassword" in authClientModule).toBe(false);
    expect("changePassword" in authClientModule).toBe(false);
  });
});
