import { describe, expect, it } from "vitest";
import {
  planCustomerCountryAndAddress,
  planLabCountry,
  planLabIdentifier,
  planPartyIdentifier,
  planUnitIdentifier,
  planUnitSubdivision,
  type LabRow,
} from "./country-and-identifiers";

const VALID_CNPJ = "11.222.333/0001-81";
const VALID_CPF = "529.982.247-25";

function lab(overrides: Partial<LabRow>): LabRow {
  return {
    id: "lab-1",
    type: "LAB",
    country: null,
    cnpj: null,
    currency: "BRL",
    timeZone: "America/Sao_Paulo",
    state: null,
    subdivision: null,
    ...overrides,
  };
}

describe("planLabCountry", () => {
  it("confirms Brazil for a lab with a valid CNPJ, BRL and a Brazilian time zone, and derives the UF", () => {
    expect(planLabCountry(lab({ cnpj: VALID_CNPJ, state: "sp" }))).toEqual({
      id: "lab-1",
      country: "BR",
      countryConfirmed: true,
      subdivision: "BR-SP",
    });
  });

  it("infers Canada from CAD and America/Toronto, unconfirmed, without a subdivision", () => {
    expect(
      planLabCountry(
        lab({ currency: "CAD", timeZone: "America/Toronto", state: "ON" }),
      ),
    ).toEqual({
      id: "lab-1",
      country: "CA",
      countryConfirmed: false,
      subdivision: null,
    });
  });

  it("leaves Brazil unconfirmed when the CNPJ is missing", () => {
    expect(planLabCountry(lab({}))).toMatchObject({
      country: "BR",
      countryConfirmed: false,
    });
  });

  it("keeps a state that is not a UF out of the subdivision", () => {
    expect(
      planLabCountry(lab({ cnpj: VALID_CNPJ, state: "XX" })),
    ).toMatchObject({ subdivision: null });
  });

  it("keeps a subdivision already set", () => {
    expect(
      planLabCountry(
        lab({ cnpj: VALID_CNPJ, state: "SP", subdivision: "BR-RJ" }),
      ),
    ).toMatchObject({ subdivision: "BR-RJ" });
  });

  it("skips customer organizations and labs that already have a country", () => {
    expect(planLabCountry(lab({ type: "CLIENT" }))).toBeNull();
    expect(planLabCountry(lab({ country: "FR" }))).toBeNull();
  });
});

describe("planLabIdentifier and planUnitIdentifier", () => {
  it("turns a lab CNPJ into a normalized BR_CNPJ identifier", () => {
    expect(
      planLabIdentifier({ id: "lab-1", type: "LAB", cnpj: VALID_CNPJ }),
    ).toEqual({
      organizationId: "lab-1",
      ownerKind: "organization",
      unitId: null,
      customerId: null,
      supplierId: null,
      scheme: "BR_CNPJ",
      value: "11222333000181",
      display: VALID_CNPJ,
      issuingCountry: "BR",
      validationState: "valid",
    });
  });

  it("keeps an invalid CNPJ with a checksum warning instead of dropping it", () => {
    expect(
      planLabIdentifier({
        id: "lab-1",
        type: "LAB",
        cnpj: "11.222.333/0001-82",
      }),
    ).toMatchObject({ scheme: "BR_CNPJ", validationState: "checksum_warning" });
  });

  it("writes nothing for an empty CNPJ or a customer organization", () => {
    expect(
      planLabIdentifier({ id: "lab-1", type: "LAB", cnpj: "  " }),
    ).toBeNull();
    expect(
      planLabIdentifier({ id: "lab-1", type: "LAB", cnpj: null }),
    ).toBeNull();
    expect(
      planLabIdentifier({ id: "c-1", type: "CLIENT", cnpj: VALID_CNPJ }),
    ).toBeNull();
  });

  it("gives a unit CNPJ to the unit", () => {
    expect(
      planUnitIdentifier({ id: 7, organizationId: "lab-1", cnpj: VALID_CNPJ }),
    ).toMatchObject({
      ownerKind: "unit",
      unitId: 7,
      customerId: null,
      scheme: "BR_CNPJ",
      value: "11222333000181",
    });
    expect(
      planUnitIdentifier({ id: 7, organizationId: "lab-1", cnpj: null }),
    ).toBeNull();
  });
});

describe("planUnitSubdivision", () => {
  const unit = {
    id: 7,
    organizationId: "lab-1",
    labCountry: "BR",
    cnpj: null,
    state: "SP",
    subdivision: null,
  };

  it("maps the UF of a unit in a Brazilian lab", () => {
    expect(planUnitSubdivision(unit)).toBe("BR-SP");
  });

  it("does nothing outside Brazil, for a non-UF state or an existing subdivision", () => {
    expect(planUnitSubdivision({ ...unit, labCountry: "CA" })).toBeNull();
    expect(planUnitSubdivision({ ...unit, state: "Ontario" })).toBeNull();
    expect(planUnitSubdivision({ ...unit, subdivision: "BR-RJ" })).toBeNull();
  });
});

describe("planPartyIdentifier", () => {
  const party = { id: 3, organizationId: "lab-1", country: null };

  it("reads a valid CNPJ as BR_CNPJ and a valid CPF as BR_CPF", () => {
    expect(
      planPartyIdentifier({ ...party, taxId: VALID_CNPJ }, "customer"),
    ).toMatchObject({
      ownerKind: "customer",
      customerId: 3,
      supplierId: null,
      scheme: "BR_CNPJ",
      value: "11222333000181",
      validationState: "valid",
    });
    expect(
      planPartyIdentifier({ ...party, taxId: VALID_CPF }, "supplier"),
    ).toMatchObject({
      ownerKind: "supplier",
      supplierId: 3,
      customerId: null,
      scheme: "BR_CPF",
      value: "52998224725",
      validationState: "valid",
    });
  });

  it("keeps anything else as UNSPECIFIED and unchecked", () => {
    expect(
      planPartyIdentifier({ ...party, taxId: "DE 123 456 789" }, "customer"),
    ).toMatchObject({
      scheme: "UNSPECIFIED",
      validationState: "unchecked",
    });
  });

  it("writes nothing without a tax ID", () => {
    expect(
      planPartyIdentifier({ ...party, taxId: null }, "customer"),
    ).toBeNull();
    expect(
      planPartyIdentifier({ ...party, taxId: " " }, "customer"),
    ).toBeNull();
  });
});

describe("planCustomerCountryAndAddress", () => {
  const base = { id: 3, organizationId: "lab-1", country: null };

  it("sets Brazil from a valid CNPJ and copies the legacy address keys into the postal ones", () => {
    expect(
      planCustomerCountryAndAddress({
        ...base,
        taxId: VALID_CNPJ,
        address: {
          cep: "01310-100",
          street: "Avenida Paulista",
          neighbourhood: "Bela Vista",
          city: "São Paulo",
          state: "SP",
        },
      }),
    ).toEqual({
      country: "BR",
      address: {
        cep: "01310-100",
        street: "Avenida Paulista",
        neighbourhood: "Bela Vista",
        city: "São Paulo",
        state: "SP",
        postalCode: "01310-100",
        locality: "Bela Vista",
        country: "BR",
        subdivision: "BR-SP",
      },
    });
  });

  it("sets Brazil from a CPF without an address", () => {
    expect(
      planCustomerCountryAndAddress({
        ...base,
        taxId: VALID_CPF,
        address: null,
      }),
    ).toEqual({ country: "BR", address: null });
  });

  it("sets Brazil from a CEP alone", () => {
    expect(
      planCustomerCountryAndAddress({
        ...base,
        taxId: null,
        address: { cep: "80530000" },
      }),
    ).toMatchObject({ country: "BR", address: { postalCode: "80530000" } });
  });

  it("never guesses a country for a garbage tax ID or a foreign address", () => {
    const garbage = planCustomerCountryAndAddress({
      ...base,
      taxId: "123",
      address: null,
    });
    expect(garbage).toBeNull();
    const foreign = planCustomerCountryAndAddress({
      ...base,
      taxId: "DE123456789",
      address: {
        street: "Industriestraße 5",
        city: "Braunschweig",
        cep: "38116",
      },
    });
    expect(foreign).toEqual({
      country: null,
      address: {
        street: "Industriestraße 5",
        city: "Braunschweig",
        cep: "38116",
        postalCode: "38116",
      },
    });
  });

  it("keeps a country already set, copies it into the address and does not derive a UF outside Brazil", () => {
    expect(
      planCustomerCountryAndAddress({
        ...base,
        country: "US",
        taxId: VALID_CNPJ,
        address: { state: "SP" },
      }),
    ).toEqual({ country: "US", address: { state: "SP", country: "US" } });
  });

  it("returns null when nothing would change", () => {
    expect(
      planCustomerCountryAndAddress({
        ...base,
        country: "BR",
        taxId: VALID_CNPJ,
        address: {
          cep: "01310-100",
          postalCode: "01310-100",
          country: "BR",
        },
      }),
    ).toBeNull();
  });
});
