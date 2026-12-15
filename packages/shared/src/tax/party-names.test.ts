import { describe, expect, it } from "vitest";
import { billingPartyNames } from "./party-names.js";
import {
  BILLING_PARTY_SNAPSHOT_VERSION,
  type CurrentBillingPartySnapshot,
  type LegacyBillingPartySnapshot,
} from "./types.js";

const BASE = {
  kind: "company",
  country: "BR",
  address: {
    street: null,
    number: null,
    complement: null,
    locality: null,
    city: null,
    subdivision: null,
    postalCode: null,
    country: "BR",
  },
  identifiers: [],
  taxRegistrations: [],
} satisfies Omit<LegacyBillingPartySnapshot, "name" | "legalName">;

describe("billingPartyNames", () => {
  it("reads a version 2 party's legal and trade names from their own fields", () => {
    const party: CurrentBillingPartySnapshot = {
      ...BASE,
      version: BILLING_PARTY_SNAPSHOT_VERSION,
      name: "Coxilha Branca Indústria de Alimentos Ltda",
      legalName: "Coxilha Branca Indústria de Alimentos Ltda",
      tradeName: "Coxilha Branca",
    };
    expect(billingPartyNames(party)).toEqual({
      legalName: "Coxilha Branca Indústria de Alimentos Ltda",
      tradeName: "Coxilha Branca",
    });
  });

  it("falls back to the name when a version 2 party has no legal name", () => {
    const party: CurrentBillingPartySnapshot = {
      ...BASE,
      version: BILLING_PARTY_SNAPSHOT_VERSION,
      name: "Laboratório Pampa",
      legalName: null,
      tradeName: null,
    };
    expect(billingPartyNames(party)).toEqual({
      legalName: "Laboratório Pampa",
      tradeName: null,
    });
  });

  it("drops a trade name that is blank or repeats the legal name", () => {
    const party: CurrentBillingPartySnapshot = {
      ...BASE,
      version: BILLING_PARTY_SNAPSHOT_VERSION,
      name: "Aéro Composants SA",
      legalName: "Aéro Composants SA",
      tradeName: " Aéro Composants SA ",
    };
    expect(billingPartyNames(party).tradeName).toBeNull();
    expect(
      billingPartyNames({ ...party, tradeName: "  " }).tradeName,
    ).toBeNull();
  });

  it("reads a party frozen before version 2 the way it was written, with the trade name in legalName", () => {
    const party: LegacyBillingPartySnapshot = {
      ...BASE,
      name: "Coxilha Branca Indústria de Alimentos Ltda",
      legalName: "Coxilha Branca",
    };
    expect(billingPartyNames(party)).toEqual({
      legalName: "Coxilha Branca Indústria de Alimentos Ltda",
      tradeName: "Coxilha Branca",
    });
  });

  it("reads a seller frozen before version 2, whose legalName repeats its name, with no trade name", () => {
    const party: LegacyBillingPartySnapshot = {
      ...BASE,
      name: "Laboratório Metrológico Pampa Ltda",
      legalName: "Laboratório Metrológico Pampa Ltda",
    };
    expect(billingPartyNames(party)).toEqual({
      legalName: "Laboratório Metrológico Pampa Ltda",
      tradeName: null,
    });
  });
});
