import { describe, expect, it } from "vitest";
import { billingPartyNames } from "./party-names.js";
import {
  BILLING_PARTY_SNAPSHOT_VERSION,
  type BillingPartySnapshot,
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
} satisfies Omit<
  BillingPartySnapshot,
  "name" | "legalName" | "tradeName" | "version"
>;

describe("billingPartyNames", () => {
  it("reads a version 2 party's legal and trade names from their own fields", () => {
    const party: BillingPartySnapshot = {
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
    const party: BillingPartySnapshot = {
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
    const party: BillingPartySnapshot = {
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
});
