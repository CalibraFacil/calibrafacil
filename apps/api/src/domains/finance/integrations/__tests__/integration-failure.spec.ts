import { describe, expect, it } from "vitest";
import { invalid } from "../../../../lib/domain-errors";
import { ContaAzulApiError } from "../conta-azul-client";
import {
  ContaAzulAppMissingError,
  ContaAzulOAuthError,
} from "../conta-azul-oauth";
import { failureOfIntegrationError } from "../failure";
import { classifyOmieFailure } from "../omie-client";

describe("failureOfIntegrationError", () => {
  it("keeps Omie's own words as the provider message, apart from our code", () => {
    const failure = failureOfIntegrationError(
      classifyOmieFailure({
        status: 500,
        body: {
          faultstring: "ERROR: Tag [CODIGO_CLIENTE] não informada",
          faultcode: "SOAP-ENV:Client-102",
        },
      }),
    );

    expect(failure).toEqual({
      code: "rejected",
      httpStatus: 500,
      providerCode: "SOAP-ENV:Client-102",
      providerMessage: "Tag [CODIGO_CLIENTE] não informada",
    });
  });

  it.each([
    [
      { status: 401, body: { faultstring: "app_key inválida" } },
      "credentials_refused",
    ],
    [
      { status: 425, body: { faultstring: "Consumo indevido" } },
      "temporarily_blocked",
    ],
    [{ status: 429, body: "Too many requests" }, "rate_limited"],
    [{ status: 406, body: null }, "api_not_enabled"],
    [
      { status: 500, body: { faultstring: "Cliente já cadastrado" } },
      "duplicate",
    ],
    [{ status: 500, body: { faultstring: "PROTO_BYEBYE" } }, "interrupted"],
  ])("classifies an Omie refusal %#", (input, code) => {
    expect(failureOfIntegrationError(classifyOmieFailure(input)).code).toBe(
      code,
    );
  });

  it("maps a Conta Azul refusal and drops our own fallback code", () => {
    expect(
      failureOfIntegrationError(
        new ContaAzulApiError({
          status: 400,
          code: "CONTA_AZUL_API_ERROR",
          message: "Conta Azul respondeu HTTP 400",
          providerMessage: "Campo data_vencimento obrigatório",
        }),
      ),
    ).toEqual({
      code: "rejected",
      httpStatus: 400,
      providerCode: null,
      providerMessage: "Campo data_vencimento obrigatório",
    });
  });

  it("asks for a reconnect when Conta Azul revokes the refresh token", () => {
    expect(
      failureOfIntegrationError(
        new ContaAzulOAuthError({ status: 400, code: "invalid_grant" }),
      ).code,
    ).toBe("reconnect_required");
    expect(failureOfIntegrationError(new ContaAzulAppMissingError()).code).toBe(
      "oauth_app_missing",
    );
  });

  it("names a currency the ERP refuses", () => {
    expect(
      failureOfIntegrationError(invalid("erp_currency_unsupported", "CAD"))
        .code,
    ).toBe("currency_unsupported");
  });
});
