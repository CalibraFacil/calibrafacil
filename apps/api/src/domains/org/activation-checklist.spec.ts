import { describe, expect, it } from "vitest";
import { organizationProfileIsComplete } from "./activation-checklist";

const brazilian = {
  name: "Laboratório Exemplo",
  cnpj: "11222333000181",
  email: "contato@lab.test",
  phone: "11999990000",
  city: "São Paulo",
  state: "SP",
  country: "BR",
  subdivision: "BR-SP",
};

describe("organizationProfileIsComplete", () => {
  it("keeps today's rule for a Brazilian lab and for a lab without a country", () => {
    expect(organizationProfileIsComplete(brazilian, false)).toBe(true);
    expect(
      organizationProfileIsComplete({ ...brazilian, country: null }, false),
    ).toBe(true);
    expect(
      organizationProfileIsComplete({ ...brazilian, cnpj: null }, true),
    ).toBe(false);
    expect(
      organizationProfileIsComplete({ ...brazilian, state: null }, false),
    ).toBe(false);
  });

  it("accepts a French lab with an identifier and no region", () => {
    const french = {
      ...brazilian,
      cnpj: null,
      city: "LYON",
      state: null,
      country: "FR",
      subdivision: null,
    };
    expect(organizationProfileIsComplete(french, true)).toBe(true);
    expect(organizationProfileIsComplete(french, false)).toBe(false);
  });

  it("asks a Canadian lab for its province", () => {
    const canadian = {
      ...brazilian,
      cnpj: null,
      city: "Montréal",
      state: null,
      country: "CA",
      subdivision: null,
    };
    expect(organizationProfileIsComplete(canadian, true)).toBe(false);
    expect(
      organizationProfileIsComplete(
        { ...canadian, subdivision: "CA-QC" },
        true,
      ),
    ).toBe(true);
  });
});
