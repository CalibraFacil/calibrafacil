import { describe, expect, it } from "vitest";
import { CERTIFICATE_LANGUAGES } from "../certificate-language";
import {
  ADDRESS_FORMATS,
  COUNTRY_PROFILES,
  GENERIC_ADDRESS_FORMAT,
  genericProfile,
  getCountryProfile,
  IDENTIFIER_SCHEMES,
  identifierSchemesForParty,
  isCountryCode,
  isSupportedCountry,
  normalizeCountryCode,
  primaryIdentifierScheme,
  SUPPORTED_COUNTRIES,
  type CountryProfile,
} from "./index";

function identifierKeys(profile: CountryProfile) {
  return [
    ...profile.identifiers.lab,
    ...profile.identifiers.unit,
    ...profile.identifiers.customerCompany,
    ...profile.identifiers.customerPerson,
    ...profile.printing.invoice,
    ...profile.printing.certificateLab,
    ...profile.printing.certificateCustomer,
  ];
}

describe("COUNTRY_PROFILES", () => {
  it("has one supported profile per supported country, with a source", () => {
    expect(Object.keys(COUNTRY_PROFILES).toSorted()).toEqual(
      [...SUPPORTED_COUNTRIES].toSorted(),
    );
    for (const country of SUPPORTED_COUNTRIES) {
      const profile = COUNTRY_PROFILES[country];
      expect(profile.code).toBe(country);
      expect(profile.supported).toBe(true);
      expect(profile.source.trim()).not.toBe("");
      expect(profile.address).toBe(ADDRESS_FORMATS[country]);
    }
  });

  it("only references identifier schemes that exist", () => {
    const profiles = [...Object.values(COUNTRY_PROFILES), genericProfile("JP")];
    for (const profile of profiles) {
      for (const key of identifierKeys(profile)) {
        expect(IDENTIFIER_SCHEMES[key], `${profile.code} ${key}`).toBeDefined();
      }
    }
  });

  it("prints only identifiers the country collects", () => {
    for (const profile of Object.values(COUNTRY_PROFILES)) {
      const collected = new Set([
        ...profile.identifiers.lab,
        ...profile.identifiers.unit,
        ...profile.identifiers.customerCompany,
        ...profile.identifiers.customerPerson,
      ]);
      for (const key of [
        ...profile.printing.invoice,
        ...profile.printing.certificateLab,
        ...profile.printing.certificateCustomer,
      ]) {
        expect(collected.has(key), `${profile.code} ${key}`).toBe(true);
      }
    }
  });

  it("keeps the Brazilian identifiers exactly as today", () => {
    expect(COUNTRY_PROFILES.BR.identifiers).toEqual({
      lab: ["BR_CNPJ"],
      unit: ["BR_CNPJ"],
      customerCompany: ["BR_CNPJ"],
      customerPerson: ["BR_CPF"],
      neverCollect: [],
    });
  });

  it("follows the SPEC identifier lists for France, Germany and the US", () => {
    expect(COUNTRY_PROFILES.FR.identifiers.lab).toEqual([
      "FR_SIREN",
      "EU_VAT",
      "FR_RCS",
    ]);
    expect(COUNTRY_PROFILES.FR.identifiers.unit).toEqual(["FR_SIRET"]);
    expect(COUNTRY_PROFILES.DE.identifiers.customerCompany).toEqual([
      "EU_VAT",
      "DE_STNR",
      "DE_HR",
    ]);
    expect(COUNTRY_PROFILES.US.identifiers.lab).toEqual([
      "US_EIN",
      "US_UEI",
      "US_STATE_PERMIT",
    ]);
  });

  it("lists the never-collect numbers", () => {
    expect(COUNTRY_PROFILES.FR.identifiers.neverCollect).toEqual(["FR_NIR"]);
    expect(COUNTRY_PROFILES.NL.identifiers.neverCollect).toEqual([
      "NL_BSN",
      "NL_OB_NUMMER",
    ]);
    expect(COUNTRY_PROFILES.US.identifiers.neverCollect).toEqual(["US_SSN"]);
    expect(COUNTRY_PROFILES.ES.identifiers.neverCollect).toEqual([]);
  });

  it("uses Letter paper in the US, Canada and Mexico only", () => {
    for (const country of SUPPORTED_COUNTRIES) {
      const expected = ["US", "CA", "MX"].includes(country) ? "Letter" : "A4";
      expect(COUNTRY_PROFILES[country].defaults.paper, country).toBe(expected);
    }
  });

  it("uses today's UI locales: fr-FR for France, de for Germany and Austria, nl for the Netherlands and Belgium, it, pl and pt-PT", () => {
    const locales = Object.fromEntries(
      SUPPORTED_COUNTRIES.map((country) => [
        country,
        COUNTRY_PROFILES[country].defaults.uiLocale,
      ]),
    );
    expect(locales).toEqual({
      BR: "pt-BR",
      MX: "es",
      CA: "en",
      US: "en",
      FR: "fr-FR",
      GB: "en",
      DE: "de",
      ES: "es",
      BE: "nl",
      AT: "de",
      NL: "nl",
      IT: "it",
      PT: "pt-PT",
      IE: "en",
      PL: "pl",
    });
    expect(COUNTRY_PROFILES.FR.defaults.uiLocaleTarget).toBe("fr-FR");
    expect(COUNTRY_PROFILES.PT.defaults.uiLocaleTarget).toBe("pt-PT");
  });

  it("uses only today's certificate languages", () => {
    for (const country of SUPPORTED_COUNTRIES) {
      expect(CERTIFICATE_LANGUAGES).toContain(
        COUNTRY_PROFILES[country].defaults.certificateLanguage,
      );
    }
    expect(COUNTRY_PROFILES.BR.defaults.certificateLanguage).toBe("pt-BR");
    expect(COUNTRY_PROFILES.MX.defaults.certificateLanguage).toBe("es-MX");
    expect(COUNTRY_PROFILES.ES.defaults.certificateLanguage).toBe("es");
    expect(COUNTRY_PROFILES.FR.defaults.certificateLanguage).toBe("fr-FR");
    expect(COUNTRY_PROFILES.DE.defaults.certificateLanguage).toBe("de+en");
    expect(COUNTRY_PROFILES.AT.defaults.certificateLanguage).toBe("de+en");
    expect(COUNTRY_PROFILES.IT.defaults.certificateLanguage).toBe("it+en");
    expect(COUNTRY_PROFILES.NL.defaults.certificateLanguage).toBe("nl+en");
    expect(COUNTRY_PROFILES.PL.defaults.certificateLanguage).toBe("pl+en");
    expect(COUNTRY_PROFILES.PT.defaults.certificateLanguage).toBe("pt-PT+en");
    expect(COUNTRY_PROFILES.BE.defaults.certificateLanguage).toBe("en");
  });

  it("uses valid IANA time zones with the expected default first", () => {
    for (const country of SUPPORTED_COUNTRIES) {
      const { timeZones } = COUNTRY_PROFILES[country].defaults;
      expect(timeZones.length).toBeGreaterThan(0);
      for (const timeZone of timeZones) {
        expect(
          () => new Intl.DateTimeFormat("en", { timeZone }),
          `${country} ${timeZone}`,
        ).not.toThrow();
      }
    }
    expect(COUNTRY_PROFILES.BR.defaults.timeZones[0]).toBe("America/Sao_Paulo");
    expect(COUNTRY_PROFILES.PL.defaults.currency).toBe("PLN");
  });

  it("has no legal-metrology authorization kind for Poland", () => {
    expect(COUNTRY_PROFILES.PL.legalMetrologyAuthorization).toBeNull();
    expect(COUNTRY_PROFILES.BR.legalMetrologyAuthorization).toBe(
      "BR_PERMISSIONARIA",
    );
  });
});

describe("genericProfile", () => {
  it("uses USD, A4, English and TAX_ID everywhere", () => {
    const profile = genericProfile("JP");
    expect(profile.code).toBe("JP");
    expect(profile.supported).toBe(false);
    expect(profile.defaults.currency).toBe("USD");
    expect(profile.defaults.paper).toBe("A4");
    expect(profile.defaults.uiLocale).toBe("en");
    expect(profile.defaults.certificateLanguage).toBe("en");
    expect(profile.address).toBe(GENERIC_ADDRESS_FORMAT);
    expect(profile.identifiers.lab).toEqual(["TAX_ID"]);
    expect(profile.identifiers.customerPerson).toEqual(["TAX_ID"]);
  });
});

describe("country codes", () => {
  it("isCountryCode accepts two uppercase letters only", () => {
    expect(isCountryCode("BR")).toBe(true);
    expect(isCountryCode("br")).toBe(false);
    expect(isCountryCode("BRA")).toBe(false);
    expect(isCountryCode(null)).toBe(false);
    expect(isCountryCode(55)).toBe(false);
  });

  it("normalizeCountryCode trims, uppercases and maps aliases", () => {
    expect(normalizeCountryCode(" br ")).toBe("BR");
    expect(normalizeCountryCode("uk")).toBe("GB");
    expect(normalizeCountryCode("EL")).toBe("GR");
    expect(normalizeCountryCode("BRA")).toBeNull();
    expect(normalizeCountryCode("")).toBeNull();
    expect(normalizeCountryCode(null)).toBeNull();
  });

  it("isSupportedCountry", () => {
    expect(isSupportedCountry("PL")).toBe(true);
    expect(isSupportedCountry("JP")).toBe(false);
    expect(isSupportedCountry("br")).toBe(false);
    expect(isSupportedCountry(null)).toBe(false);
  });
});

describe("getCountryProfile", () => {
  it("returns the supported profile", () => {
    expect(getCountryProfile("FR")).toBe(COUNTRY_PROFILES.FR);
    expect(getCountryProfile("fr")).toBe(COUNTRY_PROFILES.FR);
    expect(getCountryProfile("UK")).toBe(COUNTRY_PROFILES.GB);
  });

  it("returns a generic profile for other codes and for no code", () => {
    expect(getCountryProfile("JP").code).toBe("JP");
    expect(getCountryProfile("JP").supported).toBe(false);
    expect(getCountryProfile(null).code).toBe("");
    expect(getCountryProfile("not a country").code).toBe("");
  });
});

describe("identifier schemes per party", () => {
  it("lists the schemes and picks the first as primary", () => {
    expect(identifierSchemesForParty("BR", "customerCompany")).toEqual([
      "BR_CNPJ",
    ]);
    expect(primaryIdentifierScheme("BR", "customerPerson")).toBe("BR_CPF");
    expect(primaryIdentifierScheme("FR", "unit")).toBe("FR_SIRET");
    expect(primaryIdentifierScheme("DE", "lab")).toBe("EU_VAT");
    expect(primaryIdentifierScheme("JP", "lab")).toBe("TAX_ID");
  });

  it("returns null when the country collects nothing for that party", () => {
    expect(primaryIdentifierScheme("US", "customerPerson")).toBeNull();
    expect(identifierSchemesForParty("GB", "unit")).toEqual([]);
  });
});
