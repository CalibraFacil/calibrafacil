import { describe, expect, it } from "vitest";
import { organizationProfileIsComplete } from "./activation-checklist";

const brazilian = {
  name: "Laboratório Exemplo",
  email: "contato@lab.test",
  phone: "11999990000",
  city: "São Paulo",
  country: "BR",
  subdivision: "BR-SP",
};

describe("organizationProfileIsComplete", () => {
  it("asks a Brazilian lab, or a lab without a country, for a CNPJ and its state", () => {
    expect(organizationProfileIsComplete(brazilian, ["BR_CNPJ"])).toBe(true);
    expect(
      organizationProfileIsComplete({ ...brazilian, country: null }, [
        "BR_CNPJ",
      ]),
    ).toBe(true);
    expect(organizationProfileIsComplete(brazilian, [])).toBe(false);
    expect(organizationProfileIsComplete(brazilian, ["EU_VAT"])).toBe(false);
    expect(
      organizationProfileIsComplete({ ...brazilian, subdivision: null }, [
        "BR_CNPJ",
      ]),
    ).toBe(false);
  });

  it("accepts a French lab with an identifier and no region", () => {
    const french = {
      ...brazilian,
      city: "LYON",
      country: "FR",
      subdivision: null,
    };
    expect(organizationProfileIsComplete(french, ["FR_SIREN"])).toBe(true);
    expect(organizationProfileIsComplete(french, [])).toBe(false);
  });

  it("asks a Canadian lab for its province", () => {
    const canadian = {
      ...brazilian,
      city: "Montréal",
      country: "CA",
      subdivision: null,
    };
    expect(organizationProfileIsComplete(canadian, ["CA_BN"])).toBe(false);
    expect(
      organizationProfileIsComplete({ ...canadian, subdivision: "CA-QC" }, [
        "CA_BN",
      ]),
    ).toBe(true);
  });
});
