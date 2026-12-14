import { describe, expect, it } from "vitest";
import { assertIdentifiersAccepted } from "./party-identifiers";

describe("assertIdentifiersAccepted", () => {
  it("accepts valid numbers and numbers that only warn", () => {
    expect(() =>
      assertIdentifiersAccepted([
        { scheme: "EU_VAT", value: "DE136695976", isPrimary: true },
        { scheme: "GB_VAT", value: "GB 553 5578 81" },
        { scheme: "US_EIN", value: "12-3456789" },
      ]),
    ).not.toThrow();
  });

  it("refuses a check digit that blocks", () => {
    expect(() =>
      assertIdentifiersAccepted([{ scheme: "EU_VAT", value: "DE136695978" }]),
    ).toThrow(/dígito verificador/);
    expect(() =>
      assertIdentifiersAccepted([
        { scheme: "BR_CNPJ", value: "11.222.333/0001-80" },
      ]),
    ).toThrow(/CNPJ/);
  });

  it("refuses the same number twice, whatever its formatting", () => {
    expect(() =>
      assertIdentifiersAccepted([
        { scheme: "BR_CNPJ", value: "11.222.333/0001-81" },
        { scheme: "BR_CNPJ", value: "11222333000181" },
      ]),
    ).toThrow(/já está na lista/);
  });
});
