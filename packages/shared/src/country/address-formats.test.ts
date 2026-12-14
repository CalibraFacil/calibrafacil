import { describe, expect, it } from "vitest";
import {
  ADDRESS_FORMATS,
  checkPostalCode,
  formatPostalAddressLines,
  GENERIC_ADDRESS_FORMAT,
  getAddressFormat,
  legacyAddressFromPostal,
  normalizePostalCode,
  postalAddressFromLegacy,
} from "./address-formats";
import { SUPPORTED_COUNTRIES } from "./types";

describe("ADDRESS_FORMATS", () => {
  it("has a format for every supported country, each with a source", () => {
    for (const country of SUPPORTED_COUNTRIES) {
      const format = ADDRESS_FORMATS[country];
      expect(format.source.trim()).not.toBe("");
      expect(format.fields.length).toBeGreaterThan(0);
      expect(format.postalCode.label.trim()).not.toBe("");
    }
  });

  it("never blocks on a postal code", () => {
    for (const country of SUPPORTED_COUNTRIES) {
      expect(ADDRESS_FORMATS[country].postalCode.severity).toBe("warn");
    }
  });

  it("matches each country's own example", () => {
    for (const country of SUPPORTED_COUNTRIES) {
      const { example } = ADDRESS_FORMATS[country].postalCode;
      expect(example, country).not.toBeNull();
      expect(checkPostalCode(country, example).ok, country).toBe(true);
    }
  });

  it("adds no required field for Brazil", () => {
    const brazil = ADDRESS_FORMATS.BR;
    expect(brazil.fields.every((field) => !field.required)).toBe(true);
    expect(brazil.subdivision?.required).toBe(false);
    expect(brazil.locality?.required).toBe(false);
    expect(brazil.subdivision?.options).toHaveLength(27);
    expect(brazil.cityCode).toBe(true);
    expect(brazil.autofill).toBe("viacep");
  });

  it("uses the local postal-code labels", () => {
    expect(ADDRESS_FORMATS.BR.postalCode.label).toBe("CEP");
    expect(ADDRESS_FORMATS.US.postalCode.label).toBe("ZIP Code");
    expect(ADDRESS_FORMATS.DE.postalCode.label).toBe("PLZ");
    expect(ADDRESS_FORMATS.IE.postalCode.label).toBe("Eircode");
    expect(ADDRESS_FORMATS.IT.postalCode.label).toBe("CAP");
    expect(ADDRESS_FORMATS.PL.postalCode.label).toBe("Kod pocztowy");
    expect(ADDRESS_FORMATS.NL.autofill).toBe("pdok");
  });

  it("does not ask for a subdivision where the address has none", () => {
    for (const country of ["FR", "DE", "AT", "BE", "NL", "PL"] as const) {
      expect(ADDRESS_FORMATS[country].subdivision).toBeNull();
    }
    expect(ADDRESS_FORMATS.CA.subdivision?.required).toBe(true);
    expect(ADDRESS_FORMATS.US.subdivision?.required).toBe(true);
  });
});

describe("getAddressFormat", () => {
  it("returns the supported format, case insensitive", () => {
    expect(getAddressFormat("br")).toBe(ADDRESS_FORMATS.BR);
    expect(getAddressFormat(" CA ")).toBe(ADDRESS_FORMATS.CA);
  });

  it("falls back to the generic format", () => {
    expect(getAddressFormat("JP")).toBe(GENERIC_ADDRESS_FORMAT);
    expect(getAddressFormat(null)).toBe(GENERIC_ADDRESS_FORMAT);
    expect(GENERIC_ADDRESS_FORMAT.postalCode.pattern).toBeNull();
  });
});

describe("postal codes per country", () => {
  it.each([
    ["BR", "01310100", "01310-100", "1234"],
    ["MX", "06600", "06600", "6600"],
    ["CA", "k1a0b1", "K1A 0B1", "D1A 0B1"],
    ["US", "627011234", "62701-1234", "6270"],
    ["FR", "69003", "69003", "99000"],
    ["GB", "sw1a1aa", "SW1A 1AA", "QA1 1AA"],
    ["DE", "01067", "01067", "1067"],
    ["ES", "28014", "28014", "53000"],
    ["BE", "9000", "9000", "0900"],
    ["AT", "4020", "4020", "0400"],
    ["NL", "8011pk", "8011 PK", "8011 SA"],
    ["IT", "00184", "00184", "0018"],
    ["PT", "1100053", "1100-053", "1100-53"],
    ["IE", "a65f4e2", "A65 F4E2", "B65 F4E2"],
    ["PL", "30701", "30-701", "3070"],
  ])(
    "%s: %s normalizes to %s; %s is flagged",
    (country, raw, normalized, bad) => {
      expect(checkPostalCode(country, raw)).toEqual({
        normalized,
        ok: true,
        blocking: false,
      });
      const flagged = checkPostalCode(country, bad);
      expect(flagged.ok).toBe(false);
      expect(flagged.blocking).toBe(false);
    },
  );

  it("accepts the special GB and IE forms", () => {
    expect(checkPostalCode("GB", "GIR 0AA").ok).toBe(true);
    expect(checkPostalCode("GB", "EC1A 1BB").ok).toBe(true);
    expect(checkPostalCode("IE", "D6W 1234").ok).toBe(true);
    expect(checkPostalCode("US", "62701").ok).toBe(true);
    expect(checkPostalCode("BR", "01310-100").ok).toBe(true);
  });

  it("treats an empty postal code as not wrong", () => {
    expect(checkPostalCode("BR", "")).toEqual({
      normalized: "",
      ok: true,
      blocking: false,
    });
    expect(checkPostalCode("DE", null).ok).toBe(true);
  });

  it("accepts anything for a country without a format", () => {
    expect(checkPostalCode("JP", "100-0001").ok).toBe(true);
    expect(checkPostalCode(null, "whatever").ok).toBe(true);
  });
});

describe("normalizePostalCode", () => {
  it("uppercases and trims, leaving odd shapes alone", () => {
    expect(normalizePostalCode("BR", " 1234 ")).toBe("1234");
    expect(normalizePostalCode("CA", "k1a 0b")).toBe("K1A 0B");
    expect(normalizePostalCode("JP", " 100-0001 ")).toBe("100-0001");
    expect(normalizePostalCode("DE", " 01 067 ")).toBe("01067");
    expect(normalizePostalCode("PL", "30-701")).toBe("30-701");
    expect(normalizePostalCode("GB", "  ec1a   1bb ")).toBe("EC1A 1BB");
    expect(normalizePostalCode(null, null)).toBe("");
  });
});

describe("legacy Brazilian address", () => {
  const legacy = {
    cep: "80010-000",
    street: "Rua Exemplo",
    number: "123",
    complement: "Sala 4",
    neighbourhood: "Centro",
    city: "Curitiba",
    state: "PR",
  };

  it("maps the old keys into a PostalAddress", () => {
    expect(postalAddressFromLegacy(legacy, "BR")).toEqual({
      country: "BR",
      street: "Rua Exemplo",
      number: "123",
      complement: "Sala 4",
      locality: "Centro",
      city: "Curitiba",
      subdivision: "BR-PR",
      postalCode: "80010-000",
    });
  });

  it("round-trips back to the old shape", () => {
    expect(
      legacyAddressFromPostal(postalAddressFromLegacy(legacy, "BR")),
    ).toEqual(legacy);
  });

  it("omits empty keys and trims values", () => {
    expect(
      postalAddressFromLegacy(
        { cep: " ", street: " Rua A ", number: null, state: "sp " },
        "BR",
      ),
    ).toEqual({ country: "BR", street: "Rua A", subdivision: "BR-SP" });
  });

  it("leaves the subdivision out when the state is not a UF", () => {
    expect(postalAddressFromLegacy({ state: "XX" }, "BR")).toEqual({
      country: "BR",
    });
  });

  it("derives a subdivision only for Brazil and keeps a null country out", () => {
    expect(
      postalAddressFromLegacy({ city: "Springfield", state: "IL" }, "US"),
    ).toEqual({ country: "US", city: "Springfield" });
    expect(postalAddressFromLegacy({ state: "SP" }, null)).toEqual({});
    expect(postalAddressFromLegacy(null, null)).toEqual({});
  });

  it("maps a non-Brazilian subdivision to its short form", () => {
    expect(
      legacyAddressFromPostal({
        country: "US",
        subdivision: "US-IL",
        postalCode: "62701",
        unit: "Ste 200",
      }),
    ).toEqual({ state: "IL", cep: "62701" });
  });
});

describe("formatPostalAddressLines", () => {
  it("Brazil: street, complement, bairro, city - UF, CEP", () => {
    expect(
      formatPostalAddressLines({
        country: "BR",
        street: "Rua Exemplo",
        number: "123",
        complement: "Sala 4",
        locality: "Centro",
        city: "Curitiba",
        subdivision: "BR-PR",
        postalCode: "80010-000",
      }),
    ).toEqual([
      "Rua Exemplo, 123",
      "Sala 4",
      "Centro",
      "Curitiba - PR",
      "80010-000",
    ]);
  });

  it("United States: number first, city, state and ZIP on one line", () => {
    expect(
      formatPostalAddressLines({
        country: "US",
        street: "1234 Main St",
        complement: "Ste 200",
        city: "Springfield",
        subdivision: "US-IL",
        postalCode: "62701-1234",
      }),
    ).toEqual(["1234 Main St", "Ste 200", "Springfield, IL 62701-1234"]);
  });

  it("Canada: unit-number street, city province postal code", () => {
    expect(
      formatPostalAddressLines({
        country: "CA",
        unit: "4",
        number: "123",
        street: "Rue Principale",
        city: "Montréal",
        subdivision: "CA-QC",
        postalCode: "H2X 1Y4",
      }),
    ).toEqual(["4-123 Rue Principale", "Montréal QC H2X 1Y4"]);
  });

  it("Germany and Netherlands: street then number, postal code before city", () => {
    expect(
      formatPostalAddressLines({
        country: "DE",
        street: "Industriestraße",
        number: "5",
        postalCode: "38116",
        city: "Braunschweig",
      }),
    ).toEqual(["Industriestraße 5", "38116 Braunschweig"]);
    expect(
      formatPostalAddressLines({
        country: "NL",
        street: "Stationsplein",
        number: "12",
        unit: "A",
        postalCode: "8011 PK",
        city: "Zwolle",
      }),
    ).toEqual(["Stationsplein 12, A", "8011 PK Zwolle"]);
  });

  it("Belgium: the box word follows the address language", () => {
    const base = {
      country: "BE",
      street: "Metrologiestraat",
      number: "12",
      unit: "3",
      postalCode: "9000",
      city: "Gent",
    };
    expect(formatPostalAddressLines(base)).toEqual([
      "Metrologiestraat 12 bus 3",
      "9000 Gent",
    ]);
    expect(
      formatPostalAddressLines({ ...base, addressLanguage: "fr" })[0],
    ).toBe("Metrologiestraat 12 bte 3");
  });

  it("France and the United Kingdom", () => {
    expect(
      formatPostalAddressLines({
        country: "FR",
        number: "12",
        street: "rue des Acacias",
        complement: "Bâtiment B",
        postalCode: "69003",
        city: "Lyon",
      }),
    ).toEqual(["12 rue des Acacias", "Bâtiment B", "69003 Lyon"]);
    expect(
      formatPostalAddressLines({
        country: "GB",
        street: "Unit 4, Kingsway Business Park",
        city: "Stockport",
        postalCode: "SK4 1AA",
      }),
    ).toEqual(["Unit 4, Kingsway Business Park", "Stockport", "SK4 1AA"]);
  });

  it("Italy, Poland and Ireland", () => {
    expect(
      formatPostalAddressLines({
        country: "IT",
        street: "Via Torino",
        number: "12",
        postalCode: "20123",
        city: "Milano",
        subdivision: "IT-MI",
      }),
    ).toEqual(["Via Torino, 12", "20123 Milano MI"]);
    expect(
      formatPostalAddressLines({
        country: "PL",
        street: "ul. Przemysłowa",
        number: "15",
        unit: "2",
        postalCode: "30-701",
        city: "Kraków",
      }),
    ).toEqual(["ul. Przemysłowa 15/2", "30-701 Kraków"]);
    expect(
      formatPostalAddressLines({
        country: "IE",
        street: "Ballyhooly",
        city: "Fermoy",
        subdivision: "IE-CO",
        postalCode: "P51 AB12",
      }),
    ).toEqual(["Ballyhooly", "Fermoy", "Cork", "P51 AB12"]);
  });

  it("Mexico: colonia, postal code before the city, state", () => {
    expect(
      formatPostalAddressLines({
        country: "MX",
        street: "Av. Paseo de la Reforma",
        number: "222",
        unit: "5",
        locality: "Col. Juárez",
        postalCode: "06600",
        city: "Ciudad de México",
        subdivision: "MX-CMX",
      }),
    ).toEqual([
      "Av. Paseo de la Reforma 222 Int. 5",
      "Col. Juárez",
      "06600 Ciudad de México, CMX",
    ]);
  });

  it("uses a generic layout for an unsupported country", () => {
    expect(
      formatPostalAddressLines({
        country: "JP",
        street: "Chiyoda",
        number: "1-1",
        postalCode: "100-0001",
        city: "Tokyo",
        subdivision: "JP-13",
      }),
    ).toEqual(["Chiyoda 1-1", "100-0001 Tokyo", "13"]);
  });

  it("returns no lines for an empty address", () => {
    expect(formatPostalAddressLines({})).toEqual([]);
  });
});
