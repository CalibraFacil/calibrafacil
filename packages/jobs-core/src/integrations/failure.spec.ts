import { describe, expect, it } from "vitest";
import { OutboundRequestError } from "@calibra-facil/shared/safe-outbound-fetch";
import {
  IntegrationFailureError,
  integrationFailure,
  integrationFailureOf,
  remoteResponseFailure,
} from "./failure";

describe("integration failures", () => {
  it("maps a refused HTTP response to a code and keeps the provider's words apart", () => {
    const error = remoteResponseFailure({
      status: 422,
      data: { code: "E_TAX_ID", message: "CNPJ do cliente inválido" },
    });

    expect(integrationFailureOf(error)).toEqual({
      code: "rejected",
      httpStatus: 422,
      providerCode: "E_TAX_ID",
      providerMessage: "CNPJ do cliente inválido",
    });
  });

  it.each([
    [401, "credentials_refused"],
    [403, "credentials_refused"],
    [404, "not_found"],
    [409, "duplicate"],
    [429, "rate_limited"],
    [503, "unavailable"],
  ])("maps HTTP %i to %s", (status, code) => {
    expect(
      integrationFailureOf(remoteResponseFailure({ status, data: null })).code,
    ).toBe(code);
  });

  it("never turns an unknown error's text into the provider message", () => {
    expect(
      integrationFailureOf(new Error("Falha ao sincronizar: token=abc123")),
    ).toEqual({
      code: "unexpected",
      httpStatus: null,
      providerCode: null,
      providerMessage: null,
    });
  });

  it("treats a network failure as the ERP being unavailable", () => {
    expect(
      integrationFailureOf(new OutboundRequestError("timeout", "timed out")),
    ).toEqual({
      code: "unavailable",
      httpStatus: null,
      providerCode: "timeout",
      providerMessage: null,
    });
  });

  it("scrubs secrets and caps the provider message", () => {
    const failure = integrationFailure("rejected", {
      providerMessage: `password=hunter2 ${"x".repeat(3000)}`,
    });

    expect(failure.code).toBe("rejected");
    expect(
      failure.code === "rejected" && failure.providerMessage,
    ).not.toContain("hunter2");
    expect(
      failure.code === "rejected" ? failure.providerMessage?.length : 0,
    ).toBeLessThanOrEqual(1000);
  });

  it("reads the failure an error carries", () => {
    const failure = integrationFailure("target_disabled");
    expect(
      integrationFailureOf(new IntegrationFailureError(failure, "desativada")),
    ).toEqual(failure);
  });
});
