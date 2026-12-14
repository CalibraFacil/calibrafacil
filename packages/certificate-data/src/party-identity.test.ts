import { describe, expect, it } from "vitest";

import {
  certificateCustomerIdentifier,
  certificateLabIdentifiers,
  foreignSchemeLabel,
  freezeIdentifiers,
  identifierLabel,
  invoiceLabIdentifiers,
  postalAddressFromRecord,
  postalAddressOf,
  postalAddressText,
  primaryIdentifierLabel,
  printsAsBrazil,
} from "./party-identity.js";

describe("identifierLabel", () => {
  it.each([
    ["BR_CNPJ", "12.345.678/0001-95", null, "CNPJ"],
    ["BR_CPF", "123.456.789-09", null, "CPF"],
    ["MX_RFC", "ABC010101AB1", null, "RFC"],
    ["FR_SIRET", "732 829 320 00074", null, "SIRET"],
    ["FR_SIREN", "732 829 320", null, "SIREN"],
    ["GB_VAT", "GB 980 7806 84", null, "VAT number"],
    ["EU_VAT", "DE136695976", "DE", "USt-IdNr."],
    ["EU_VAT", "DE136695976", null, "USt-IdNr."],
    ["EU_VAT", "ATU13585627", "AT", "UID-Nummer"],
    ["EU_VAT", "FR40303265045", "FR", "TVA intracommunautaire"],
    ["EU_VAT", "SE556677889901", "SE", "VAT"],
  ])("%s %s (%s) prints as %s", (scheme, display, issuing, expected) => {
    expect(identifierLabel(scheme, display, issuing)).toBe(expected);
  });

  it("keeps an unknown scheme's own key rather than guessing", () => {
    expect(identifierLabel("XX_FUTURE", "123", null)).toBe("XX_FUTURE");
  });
});

describe("freezeIdentifiers", () => {
  it("puts the primary first and freezes scheme, label and display only", () => {
    expect(
      freezeIdentifiers([
        { scheme: "FR_SIREN", display: "732 829 320", isPrimary: false },
        {
          scheme: "EU_VAT",
          display: "FR40303265045",
          issuingCountry: "FR",
          isPrimary: true,
        },
        { scheme: "FR_RCS", display: " ", isPrimary: false },
      ]),
    ).toEqual([
      {
        scheme: "EU_VAT",
        label: "TVA intracommunautaire",
        display: "FR40303265045",
      },
      { scheme: "FR_SIREN", label: "SIREN", display: "732 829 320" },
    ]);
  });
});

describe("print rules", () => {
  const french = freezeIdentifiers([
    { scheme: "FR_SIREN", display: "732 829 320", isPrimary: true },
    { scheme: "EU_VAT", display: "FR40303265045", issuingCountry: "FR" },
    { scheme: "FR_RCS", display: "RCS Paris 732 829 320" },
  ]);

  it("treats a lab without a country as Brazilian", () => {
    expect(printsAsBrazil(null)).toBe(true);
    expect(printsAsBrazil(undefined)).toBe(true);
    expect(printsAsBrazil("br")).toBe(true);
    expect(printsAsBrazil("FR")).toBe(false);
  });

  it("prints no lab identifier on a French certificate", () => {
    expect(certificateLabIdentifiers("FR", french)).toEqual([]);
  });

  it("prints the Belgian enterprise number on a Belgian certificate", () => {
    const belgian = freezeIdentifiers([
      { scheme: "BE_KBO", display: "0123.456.749", isPrimary: true },
      { scheme: "EU_VAT", display: "BE0123456749", issuingCountry: "BE" },
    ]);
    expect(certificateLabIdentifiers("BE", belgian)).toEqual([
      {
        label: "Ondernemingsnummer / Numéro d'entreprise",
        display: "0123.456.749",
      },
    ]);
  });

  it("prints the French invoice identifiers on lab documents", () => {
    expect(invoiceLabIdentifiers("FR", french)).toEqual([
      { label: "SIREN", display: "732 829 320" },
      { label: "TVA intracommunautaire", display: "FR40303265045" },
      { label: "RCS", display: "RCS Paris 732 829 320" },
    ]);
  });

  it("prints a Mexican customer's RFC on a Mexican certificate", () => {
    const customer = freezeIdentifiers([
      { scheme: "MX_RFC", display: "ABC010101AB1", isPrimary: true },
    ]);
    expect(certificateCustomerIdentifier("MX", customer)).toEqual({
      label: "RFC",
      display: "ABC010101AB1",
    });
  });

  it("prints no customer identifier where the country prints none", () => {
    const german = freezeIdentifiers([
      { scheme: "EU_VAT", display: "DE136695976", issuingCountry: "DE" },
    ]);
    expect(certificateCustomerIdentifier("MX", german)).toBeNull();
    expect(certificateCustomerIdentifier("FR", german)).toBeNull();
  });

  it("names only a non-Brazilian scheme for a Brazilian lab", () => {
    expect(
      foreignSchemeLabel(
        freezeIdentifiers([
          { scheme: "BR_CNPJ", display: "x", isPrimary: true },
        ]),
      ),
    ).toBeNull();
    expect(
      foreignSchemeLabel(
        freezeIdentifiers([
          { scheme: "UNSPECIFIED", display: "x", isPrimary: true },
        ]),
      ),
    ).toBeNull();
    expect(
      foreignSchemeLabel(
        freezeIdentifiers([
          {
            scheme: "EU_VAT",
            display: "DE136695976",
            issuingCountry: "DE",
            isPrimary: true,
          },
        ]),
      ),
    ).toBe("USt-IdNr.");
    expect(foreignSchemeLabel(undefined)).toBeNull();
  });

  it("falls back to the generic label for a generic identifier", () => {
    expect(
      primaryIdentifierLabel(
        freezeIdentifiers([
          { scheme: "TAX_ID", display: "x", isPrimary: true },
        ]),
      ),
    ).toBeNull();
  });
});

describe("postal addresses", () => {
  it("builds a postal address from the columns, the legacy ones as fallback", () => {
    expect(
      postalAddressOf("fr", {
        street: "rue de la Paix",
        number: "12",
        neighbourhood: " ",
        city: "Paris",
        cep: "75002",
        subdivision: null,
      }),
    ).toEqual({
      country: "FR",
      street: "rue de la Paix",
      number: "12",
      city: "Paris",
      postalCode: "75002",
    });
  });

  it("prints a French address in French order", () => {
    expect(
      postalAddressText({
        country: "FR",
        street: "rue de la Paix",
        number: "12",
        complement: "Bâtiment B",
        city: "Paris",
        postalCode: "75002",
      }),
    ).toBe("12 rue de la Paix — Bâtiment B — 75002 Paris");
  });

  it("prints a German address in German order", () => {
    expect(
      postalAddressText(
        postalAddressFromRecord("DE", {
          street: "Musterstraße",
          number: "5",
          city: "Berlin",
          postalCode: "10115",
        }),
      ),
    ).toBe("Musterstraße 5 — 10115 Berlin");
  });

  it("keeps the Belgian box word of the address language", () => {
    expect(
      postalAddressText(
        postalAddressFromRecord("BE", {
          street: "Rue Neuve",
          number: "1",
          unit: "3",
          city: "Bruxelles",
          postalCode: "1000",
          addressLanguage: "fr",
        }),
      ),
    ).toBe("Rue Neuve 1 bte 3 — 1000 Bruxelles");
  });

  it("prints nothing for an empty address", () => {
    expect(postalAddressText({ country: "FR" })).toBeNull();
    expect(postalAddressText(undefined)).toBeNull();
  });
});
