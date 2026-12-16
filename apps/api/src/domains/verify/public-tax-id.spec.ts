import { describe, expect, it } from "vitest";
import type { SubjectIdentifier } from "@calibra-facil/shared/subject-identifier";
import { publicSubjectIdentifier, withPublicSigner } from "./public-tax-id";

const CPF: SubjectIdentifier = {
  scheme: "BR_CPF",
  value: "12345678900",
  country: "BR",
};

describe("publicSubjectIdentifier (roadmap 2 D3, LGPD)", () => {
  it("shows only the middle six digits of a CPF", () => {
    expect(publicSubjectIdentifier(CPF)).toEqual({
      ...CPF,
      value: "***.456.789-**",
    });
  });

  it("shows a CNPJ (a company, public in the register) with its mask", () => {
    expect(
      publicSubjectIdentifier({
        scheme: "BR_CNPJ",
        value: "12345678000195",
        country: "BR",
      }),
    ).toEqual({
      scheme: "BR_CNPJ",
      value: "12.345.678/0001-95",
      country: "BR",
    });
  });

  it("shows an organization identifier as read", () => {
    expect(
      publicSubjectIdentifier({
        scheme: "EU_VAT",
        value: "FR12345678901",
        country: "FR",
      }),
    ).toEqual({ scheme: "EU_VAT", value: "FR12345678901", country: "FR" });
  });

  it("hides a CPF it cannot read and an absent identifier", () => {
    expect(publicSubjectIdentifier({ ...CPF, value: "abc" })).toBeNull();
    expect(publicSubjectIdentifier(null)).toBeNull();
  });

  it("masks the signer of a verdict and leaves the rest alone", () => {
    expect(
      withPublicSigner({
        overall: "VALID",
        signer: { commonName: "Fulano", identifier: CPF },
      }),
    ).toEqual({
      overall: "VALID",
      signer: {
        commonName: "Fulano",
        identifier: { ...CPF, value: "***.456.789-**" },
      },
    });
    expect(withPublicSigner({ overall: "UNSIGNED", signer: null })).toEqual({
      overall: "UNSIGNED",
      signer: null,
    });
  });
});
