import { describe, expect, it } from "vitest";
import {
  checkIdentifier,
  detectBrazilianTaxIdScheme,
  euVatPrefixForCountry,
  formatIdentifier,
  IDENTIFIER_SCHEMES,
  identifierFromLegacyTaxId,
  normalizeIdentifier,
} from "./identifier-schemes";
import {
  IDENTIFIER_SCHEME_KEYS,
  type IdentifierNote,
  type IdentifierSchemeKey,
  type IdentifierValidationState,
} from "./types";

type Expectation = {
  raw: string;
  state: IdentifierValidationState;
  blocking?: boolean;
  note?: IdentifierNote | null;
  display?: string;
  value?: string;
};

function expectCheck(
  scheme: IdentifierSchemeKey,
  cases: readonly Expectation[],
  options?: { issuingCountry?: string },
) {
  for (const testCase of cases) {
    const check = checkIdentifier(scheme, testCase.raw, options);
    expect(check.state, `${scheme} ${testCase.raw}`).toBe(testCase.state);
    expect(check.blocking, `${scheme} ${testCase.raw} blocking`).toBe(
      testCase.blocking ?? false,
    );
    if (testCase.note !== undefined) {
      expect(check.note, `${scheme} ${testCase.raw} note`).toBe(testCase.note);
    }
    if (testCase.display !== undefined) {
      expect(check.display).toBe(testCase.display);
    }
    if (testCase.value !== undefined) {
      expect(check.value).toBe(testCase.value);
    }
  }
}

describe("IDENTIFIER_SCHEMES", () => {
  it("has one entry per key, each with its own key and a source", () => {
    expect(Object.keys(IDENTIFIER_SCHEMES).toSorted()).toEqual(
      [...IDENTIFIER_SCHEME_KEYS].toSorted(),
    );
    for (const key of IDENTIFIER_SCHEME_KEYS) {
      const scheme = IDENTIFIER_SCHEMES[key];
      expect(scheme.key).toBe(key);
      expect(scheme.source.trim()).not.toBe("");
      expect(scheme.localName.trim()).not.toBe("");
    }
  });

  it("accepts every scheme's own example without a warning", () => {
    for (const key of IDENTIFIER_SCHEME_KEYS) {
      const example = IDENTIFIER_SCHEMES[key].example;
      if (example === null) continue;
      const check = checkIdentifier(key, example);
      expect(["valid", "unchecked"], `${key} ${example}`).toContain(
        check.state,
      );
    }
  });

  it("blocks only the high-confidence checksums of decision D3", () => {
    const blocking = IDENTIFIER_SCHEME_KEYS.filter(
      (key) => IDENTIFIER_SCHEMES[key].checksumSeverity === "block",
    );
    expect(blocking.toSorted()).toEqual(
      ["AT_FN", "BR_CNPJ", "BR_CPF", "ES_NIF", "PL_NIP", "PL_REGON"].toSorted(),
    );
  });

  it("sets hasChecksum consistently with the checksum severity", () => {
    for (const key of IDENTIFIER_SCHEME_KEYS) {
      const scheme = IDENTIFIER_SCHEMES[key];
      if (!scheme.hasChecksum) expect(scheme.checksumSeverity).toBe("none");
    }
  });
});

describe("normalizeIdentifier", () => {
  it("uppercases and strips separators for compact schemes", () => {
    expect(normalizeIdentifier("BR_CNPJ", "12.abc.345/01de-35")).toBe(
      "12ABC34501DE35",
    );
    expect(normalizeIdentifier("FR_SIREN", " 443 061 841 ")).toBe("443061841");
    expect(normalizeIdentifier("MX_RFC", "ñaña-850101-ab1")).toBe(
      "ÑAÑA850101AB1",
    );
  });

  it("keeps free text for text schemes", () => {
    expect(normalizeIdentifier("FR_RCS", "  RCS   Paris 443 061 841 ")).toBe(
      "RCS Paris 443 061 841",
    );
    expect(normalizeIdentifier("DE_HR", "HRB  45678 B")).toBe("HRB 45678 B");
    expect(normalizeIdentifier("IT_REA", "MI-1234567")).toBe("MI-1234567");
    expect(normalizeIdentifier("TAX_ID", " ab  12 ")).toBe("ab 12");
    expect(normalizeIdentifier("UNSPECIFIED", null)).toBe("");
  });

  it("applies the scheme-specific clean-ups", () => {
    expect(normalizeIdentifier("GB_VAT", "GB 980 7806 84")).toBe("980780684");
    expect(normalizeIdentifier("GB_CRN", "445790")).toBe("00445790");
    expect(normalizeIdentifier("PL_KRS", "28860")).toBe("0000028860");
    expect(normalizeIdentifier("AT_FN", "FN 575737 Y")).toBe("575737y");
    expect(normalizeIdentifier("BE_KBO", "BE 0403.200.393")).toBe("0403200393");
    expect(normalizeIdentifier("BE_KBO", "403200393")).toBe("0403200393");
    expect(normalizeIdentifier("DE_STNR", "181 / 815 / 08155")).toBe(
      "181/815/08155",
    );
    expect(normalizeIdentifier("EU_VAT", "gr 123456789")).toBe("EL123456789");
    expect(normalizeIdentifier("ES_NIF", "ES B12345674")).toBe("B12345674");
    expect(normalizeIdentifier("PT_NIF", "PT 501 442 600")).toBe("501442600");
    expect(normalizeIdentifier("IT_PIVA", "IT 00743110157")).toBe(
      "00743110157",
    );
    expect(normalizeIdentifier("PL_NIP", "PL 223-456-78-95")).toBe(
      "2234567895",
    );
  });
});

describe("formatIdentifier", () => {
  it("prints the local display form", () => {
    expect(formatIdentifier("BR_CNPJ", "12ABC34501DE35")).toBe(
      "12.ABC.345/01DE-35",
    );
    expect(formatIdentifier("BR_CPF", "52998224725")).toBe("529.982.247-25");
    expect(formatIdentifier("FR_SIREN", "123456782")).toBe("123 456 782");
    expect(formatIdentifier("FR_SIRET", "12345678200010")).toBe(
      "123 456 782 00010",
    );
    expect(formatIdentifier("GB_VAT", "980780684")).toBe("GB 980 7806 84");
    expect(formatIdentifier("US_EIN", "123456789")).toBe("12-3456789");
    expect(formatIdentifier("BE_KBO", "0403200393")).toBe("0403.200.393");
    expect(formatIdentifier("PL_NIP", "2234567895")).toBe("223-456-78-95");
    expect(formatIdentifier("CA_GST_HST", "123456789RT0001")).toBe(
      "123456789 RT 0001",
    );
    expect(formatIdentifier("CA_QST", "1234567890TQ0001")).toBe(
      "1234567890 TQ 0001",
    );
    expect(formatIdentifier("AT_FN", "575737y")).toBe("FN 575737 y");
    expect(formatIdentifier("DE_WIDNR", "DE12345678900001")).toBe(
      "DE123456789-00001",
    );
  });

  it("returns the value as-is when it does not fit the display shape", () => {
    expect(formatIdentifier("FR_SIREN", "1234")).toBe("1234");
    expect(formatIdentifier("NL_KVK", "12345678")).toBe("12345678");
  });
});

describe("checkIdentifier: Brazil", () => {
  it("validates the CNPJ, alphanumeric included, and blocks on failure", () => {
    expectCheck("BR_CNPJ", [
      {
        raw: "12.ABC.345/01DE-35",
        state: "valid",
        display: "12.ABC.345/01DE-35",
        value: "12ABC34501DE35",
      },
      { raw: "11.222.333/0001-81", state: "valid" },
      { raw: "11.222.333/0001-82", state: "checksum_warning", blocking: true },
      { raw: "00.000.000/0000-00", state: "checksum_warning", blocking: true },
      { raw: "123", state: "format_warning", blocking: true, note: null },
      {
        raw: "529.982.247-25",
        state: "format_warning",
        blocking: true,
        note: "wrong_length_for_cnpj_or_cpf",
      },
    ]);
  });

  it("validates the CPF and blocks on failure", () => {
    expectCheck("BR_CPF", [
      { raw: "529.982.247-25", state: "valid", display: "529.982.247-25" },
      { raw: "529.982.247-26", state: "checksum_warning", blocking: true },
      { raw: "111.111.111-11", state: "checksum_warning", blocking: true },
      {
        raw: "11.222.333/0001-81",
        state: "format_warning",
        blocking: true,
        note: "wrong_length_for_cnpj_or_cpf",
      },
    ]);
  });

  it("reports BR as the issuing country", () => {
    expect(checkIdentifier("BR_CNPJ", "11222333000181").issuingCountry).toBe(
      "BR",
    );
  });
});

describe("checkIdentifier: Mexico", () => {
  it("checks the RFC check digit and only warns", () => {
    expectCheck("MX_RFC", [
      { raw: "SAT970701NN3", state: "valid" },
      { raw: "GODE561231GR8", state: "valid" },
      { raw: "sat970701nn3", state: "valid", value: "SAT970701NN3" },
      { raw: "SAT970701NN4", state: "checksum_warning", blocking: false },
      { raw: "GODE561231GR9", state: "checksum_warning", blocking: false },
      { raw: "SAT971301NN3", state: "format_warning", blocking: false },
      { raw: "ABC", state: "format_warning", blocking: false },
    ]);
  });

  it("accepts the generic RFCs with a note", () => {
    expectCheck("MX_RFC", [
      { raw: "XAXX010101000", state: "valid", note: "generic_rfc" },
      { raw: "XEXX010101000", state: "valid", note: "generic_rfc" },
    ]);
  });
});

describe("checkIdentifier: Canada", () => {
  it("only warns when the BN fails Luhn, as the CRA's own sample does", () => {
    expectCheck("CA_BN", [
      { raw: "123456782", state: "valid" },
      {
        raw: "123456789",
        state: "checksum_warning",
        blocking: false,
        note: "ca_bn_luhn_unreliable",
      },
      { raw: "12345678", state: "format_warning", blocking: false },
    ]);
  });

  it("checks the GST/HST, QST and NEQ shapes", () => {
    expectCheck("CA_GST_HST", [
      { raw: "123456789 RT 0001", state: "unchecked" },
      {
        raw: "123456789RT0001",
        state: "unchecked",
        display: "123456789 RT 0001",
      },
      { raw: "123456789RP0001", state: "format_warning", blocking: false },
    ]);
    expectCheck("CA_QST", [
      { raw: "1234567890TQ 0001", state: "unchecked" },
      { raw: "1234567890NR0001", state: "unchecked" },
      { raw: "1234567890", state: "format_warning", blocking: false },
    ]);
    expectCheck("CA_NEQ", [
      { raw: "1234567890", state: "unchecked" },
      { raw: "1234567890TQ0001", state: "format_warning" },
    ]);
    expectCheck("CA_PST", [
      { raw: "PST-1234-5678", state: "unchecked", value: "PST-1234-5678" },
    ]);
  });
});

describe("checkIdentifier: United States", () => {
  it("checks the EIN shape and prefix, never a check digit", () => {
    expectCheck("US_EIN", [
      {
        raw: "12-3456789",
        state: "unchecked",
        note: "no_check_digit",
        display: "12-3456789",
      },
      { raw: "123456789", state: "unchecked", display: "12-3456789" },
      { raw: "07-1234567", state: "format_warning", blocking: false },
      { raw: "12-345678", state: "format_warning", blocking: false },
    ]);
  });

  it("checks the UEI character rules", () => {
    expectCheck("US_UEI", [
      { raw: "J7M9HPTGJ1S8", state: "unchecked" },
      { raw: "0ABCDEFGHJKL", state: "format_warning" },
      { raw: "ABCDEFGHIJKL", state: "format_warning" },
      { raw: "ABCDEFGHJKLO", state: "format_warning" },
    ]);
  });

  it("keeps a state permit as text", () => {
    expectCheck("US_STATE_PERMIT", [
      { raw: " IL 1234-5678 ", state: "unchecked", value: "IL 1234-5678" },
      { raw: "", state: "format_warning", blocking: false },
    ]);
  });
});

describe("checkIdentifier: France", () => {
  it("checks SIREN with Luhn and only warns", () => {
    expectCheck("FR_SIREN", [
      { raw: "443 061 841", state: "valid", display: "443 061 841" },
      { raw: "552081317", state: "valid" },
      { raw: "443061842", state: "checksum_warning", blocking: false },
      { raw: "44306184", state: "format_warning", blocking: false },
    ]);
  });

  it("checks SIRET with Luhn and the La Poste exception", () => {
    expectCheck("FR_SIRET", [
      { raw: "44306184100047", state: "valid", display: "443 061 841 00047" },
      { raw: "55208131766522", state: "valid" },
      { raw: "35600000000048", state: "valid", note: null },
      { raw: "35600000000001", state: "valid", note: "siret_la_poste" },
      { raw: "44306184100048", state: "checksum_warning", blocking: false },
      { raw: "35600000000002", state: "checksum_warning", blocking: false },
    ]);
  });

  it("keeps the RCS mention as text", () => {
    expectCheck("FR_RCS", [
      { raw: "RCS Paris 443 061 841", state: "unchecked" },
    ]);
  });
});

describe("checkIdentifier: EU VAT", () => {
  it("France: numeric key checked, alphanumeric key unchecked, warn only", () => {
    expectCheck("EU_VAT", [
      { raw: "FR64443061841", state: "valid" },
      { raw: "FR 03 552081317", state: "valid", value: "FR03552081317" },
      { raw: "FR65443061841", state: "checksum_warning", blocking: false },
      { raw: "FRX4443061841", state: "unchecked", note: null },
      { raw: "FR6444306184", state: "format_warning", blocking: false },
    ]);
  });

  it("Germany: MOD 11,10 blocks", () => {
    expectCheck("EU_VAT", [
      { raw: "DE136695976", state: "valid" },
      { raw: "DE136695978", state: "checksum_warning", blocking: true },
      { raw: "DE13669597", state: "format_warning", blocking: true },
    ]);
  });

  it("Austria: UID check blocks", () => {
    expectCheck("EU_VAT", [
      { raw: "ATU13585627", state: "valid" },
      { raw: "ATU13585626", state: "checksum_warning", blocking: true },
      { raw: "AT13585627", state: "format_warning", blocking: true },
    ]);
  });

  it("Belgium: mod 97 warns, 1-series accepted", () => {
    expectCheck("EU_VAT", [
      { raw: "BE0403200393", state: "valid" },
      { raw: "BE1234567894", state: "valid" },
      { raw: "BE0403200394", state: "checksum_warning", blocking: false },
      { raw: "BE2403200393", state: "format_warning", blocking: false },
    ]);
  });

  it("Netherlands: elfproef or mod 97-10, failure warns with a note", () => {
    expectCheck("EU_VAT", [
      { raw: "NL004495445B01", state: "valid" },
      { raw: "NL002455799B11", state: "valid" },
      {
        raw: "NL123456789B90",
        state: "checksum_warning",
        blocking: false,
        note: "nl_vat_two_regimes",
      },
      { raw: "NL123456789", state: "format_warning", blocking: false },
    ]);
  });

  it("Ireland: current and legacy forms", () => {
    expectCheck("EU_VAT", [
      { raw: "IE6433435F", state: "valid" },
      { raw: "IE6433435OA", state: "valid" },
      { raw: "IE6433435IH", state: "valid" },
      { raw: "IE8D79739I", state: "valid" },
      { raw: "IE6433435E", state: "checksum_warning", blocking: false },
    ]);
  });

  it("Italy, Portugal: warn only", () => {
    expectCheck("EU_VAT", [
      { raw: "IT00743110157", state: "valid" },
      { raw: "IT00743110158", state: "checksum_warning", blocking: false },
      { raw: "PT501442600", state: "valid" },
      { raw: "PT501442601", state: "checksum_warning", blocking: false },
    ]);
  });

  it("Spain: follows the NIF rules (persons block, entities warn)", () => {
    expectCheck("EU_VAT", [
      { raw: "ESA28015865", state: "valid" },
      { raw: "ESX1234567L", state: "valid" },
      { raw: "ES12345678Z", state: "valid" },
      { raw: "ES12345678A", state: "checksum_warning", blocking: true },
      { raw: "ESA28015866", state: "checksum_warning", blocking: false },
    ]);
  });

  it("Poland: NIP weights block", () => {
    expectCheck("EU_VAT", [
      { raw: "PL2234567895", state: "valid" },
      { raw: "PL2234567894", state: "checksum_warning", blocking: true },
    ]);
  });

  it("other member states are unchecked with a note, Greece as EL", () => {
    const greek = checkIdentifier("EU_VAT", "EL123456789");
    expect(greek.state).toBe("unchecked");
    expect(greek.note).toBe("vat_member_state_unchecked");
    expect(greek.issuingCountry).toBe("EL");
    expect(checkIdentifier("EU_VAT", "GR123456789").issuingCountry).toBe("EL");
    expect(checkIdentifier("EU_VAT", "SE556677889901").state).toBe("unchecked");
  });

  it("uses the member-state prefix as the issuing country", () => {
    expect(checkIdentifier("EU_VAT", "DE136695976").issuingCountry).toBe("DE");
    expect(checkIdentifier("EU_VAT", "ATU13585627").issuingCountry).toBe("AT");
  });

  it("adds the prefix from the issuing country when it is missing", () => {
    const check = checkIdentifier("EU_VAT", "136695976", {
      issuingCountry: "DE",
    });
    expect(check.value).toBe("DE136695976");
    expect(check.state).toBe("valid");
    expect(
      checkIdentifier("EU_VAT", "U13585627", { issuingCountry: "at" }).value,
    ).toBe("ATU13585627");
    expect(
      checkIdentifier("EU_VAT", "123456789", { issuingCountry: "GR" }).value,
    ).toBe("EL123456789");
  });

  it("warns on an unknown or missing prefix", () => {
    const unknown = checkIdentifier("EU_VAT", "GB980780684");
    expect(unknown.state).toBe("format_warning");
    expect(unknown.blocking).toBe(false);
    expect(unknown.issuingCountry).toBeNull();
    expect(checkIdentifier("EU_VAT", "136695976").state).toBe("format_warning");
    expect(checkIdentifier("EU_VAT", "DE").state).toBe("format_warning");
  });
});

describe("euVatPrefixForCountry", () => {
  it("maps Greece to EL and rejects non-members", () => {
    expect(euVatPrefixForCountry("GR")).toBe("EL");
    expect(euVatPrefixForCountry("de")).toBe("DE");
    expect(euVatPrefixForCountry("GB")).toBeNull();
    expect(euVatPrefixForCountry(null)).toBeNull();
  });
});

describe("checkIdentifier: United Kingdom", () => {
  it("only warns on the VAT checksum, since HMRC's own example fails it", () => {
    expectCheck("GB_VAT", [
      {
        raw: "GB 980 7806 84",
        state: "valid",
        value: "980780684",
        display: "GB 980 7806 84",
      },
      { raw: "220430231", state: "valid" },
      { raw: "123456727", state: "valid" },
      { raw: "980780684000", state: "valid", display: "GB 980 7806 84 000" },
      {
        raw: "553557881",
        state: "checksum_warning",
        blocking: false,
        note: "gb_vat_check_unreliable",
      },
      { raw: "GD001", state: "unchecked" },
      {
        raw: "XI 987 6543 21",
        state: "checksum_warning",
        display: "XI 987 6543 21",
      },
      { raw: "12345", state: "format_warning", blocking: false },
    ]);
  });

  it("pads the company number and warns on an unknown prefix", () => {
    expectCheck("GB_CRN", [
      { raw: "445790", state: "unchecked", value: "00445790" },
      { raw: "SC123456", state: "unchecked" },
      { raw: "NI012345", state: "unchecked" },
      { raw: "ZZ123456", state: "format_warning", blocking: false },
      { raw: "SC1234567", state: "format_warning", blocking: false },
    ]);
  });
});

describe("checkIdentifier: Germany", () => {
  it("checks the Steuernummer shape only", () => {
    expectCheck("DE_STNR", [
      { raw: "181/815/08155", state: "unchecked" },
      { raw: "66815/08156", state: "unchecked" },
      { raw: "2181081508155", state: "unchecked" },
      { raw: "12345", state: "format_warning", blocking: false },
    ]);
  });

  it("keeps the Handelsregister as text and checks the W-IdNr. shape", () => {
    expectCheck("DE_HR", [{ raw: "HRB 45678", state: "unchecked" }]);
    expectCheck("DE_WIDNR", [
      {
        raw: "DE123456789-00001",
        state: "unchecked",
        display: "DE123456789-00001",
      },
      { raw: "DE123456789", state: "format_warning", blocking: false },
    ]);
  });
});

describe("checkIdentifier: Austria", () => {
  it("checks the Firmenbuchnummer letter and blocks", () => {
    expectCheck("AT_FN", [
      {
        raw: "FN 575737 y",
        state: "valid",
        value: "575737y",
        display: "FN 575737 y",
      },
      { raw: "40057h", state: "valid" },
      { raw: "575737a", state: "checksum_warning", blocking: true },
      { raw: "575737c", state: "format_warning", blocking: true },
      { raw: "1234567y", state: "format_warning", blocking: true },
    ]);
  });
});

describe("checkIdentifier: Belgium", () => {
  it("checks mod 97 and only warns", () => {
    expectCheck("BE_KBO", [
      { raw: "0403.200.393", state: "valid", display: "0403.200.393" },
      { raw: "0202.239.951", state: "valid" },
      { raw: "1234.567.894", state: "valid" },
      { raw: "0417.497.106", state: "valid" },
      { raw: "403200393", state: "valid", value: "0403200393" },
      { raw: "0403.200.394", state: "checksum_warning", blocking: false },
    ]);
  });

  it("notes an establishment-unit number", () => {
    expectCheck("BE_KBO", [
      {
        raw: "2.123.456.789",
        state: "format_warning",
        blocking: false,
        note: "be_starts_with_establishment",
      },
    ]);
  });
});

describe("checkIdentifier: Netherlands", () => {
  it("checks KvK shape and RSIN elfproef", () => {
    expectCheck("NL_KVK", [
      { raw: "12345678", state: "unchecked" },
      { raw: "01234567", state: "unchecked", value: "01234567" },
      { raw: "1234567", state: "format_warning", blocking: false },
    ]);
    expectCheck("NL_RSIN", [
      { raw: "111222333", state: "valid" },
      { raw: "111222334", state: "checksum_warning", blocking: false },
    ]);
  });
});

describe("checkIdentifier: Ireland", () => {
  it("checks the CRO shape", () => {
    expectCheck("IE_CRO", [
      { raw: "368047", state: "unchecked" },
      { raw: "12965", state: "unchecked" },
      { raw: "IE368047", state: "format_warning", blocking: false },
    ]);
  });
});

describe("checkIdentifier: Spain", () => {
  it("blocks on a wrong DNI or NIE letter", () => {
    expectCheck("ES_NIF", [
      { raw: "12345678Z", state: "valid" },
      { raw: "12345678-z", state: "valid", value: "12345678Z" },
      { raw: "X1234567L", state: "valid" },
      { raw: "Y1234567X", state: "valid" },
      { raw: "Z1234567R", state: "valid" },
      { raw: "12345678A", state: "checksum_warning", blocking: true },
      { raw: "X1234567A", state: "checksum_warning", blocking: true },
    ]);
  });

  it("only warns on K/L/M and entity NIFs", () => {
    expectCheck("ES_NIF", [
      { raw: "K1234567L", state: "valid" },
      { raw: "K1234567A", state: "checksum_warning", blocking: false },
      { raw: "A28015865", state: "valid" },
      { raw: "A58818501", state: "valid" },
      { raw: "B12345674", state: "valid" },
      { raw: "Q2826000H", state: "valid" },
      { raw: "Q28260008", state: "checksum_warning", blocking: false },
      { raw: "A2801586F", state: "checksum_warning", blocking: false },
      { raw: "A28015866", state: "checksum_warning", blocking: false },
      { raw: "ES B12345674", state: "valid", value: "B12345674" },
      { raw: "12345", state: "format_warning", blocking: false },
    ]);
  });
});

describe("checkIdentifier: Portugal", () => {
  it("checks mod 11 and only warns", () => {
    expectCheck("PT_NIF", [
      { raw: "999999990", state: "valid" },
      { raw: "501442600", state: "valid" },
      { raw: "123456789", state: "valid" },
      { raw: "501442601", state: "checksum_warning", blocking: false },
      { raw: "50144260", state: "format_warning", blocking: false },
    ]);
  });
});

describe("checkIdentifier: Italy", () => {
  it("checks the P.IVA and only warns", () => {
    expectCheck("IT_PIVA", [
      { raw: "00743110157", state: "valid" },
      { raw: "12345678903", state: "valid" },
      { raw: "00488410010", state: "valid" },
      { raw: "00743110158", state: "checksum_warning", blocking: false },
    ]);
  });

  it("checks the Codice Fiscale of persons and entities", () => {
    expectCheck("IT_CF", [
      { raw: "RSSMRA85T10A562S", state: "valid" },
      { raw: "MRTMTT91D08F205J", state: "valid" },
      { raw: "rssmra85t10a562s", state: "valid" },
      { raw: "00743110157", state: "valid" },
      { raw: "RSSMRA85T10A562T", state: "checksum_warning", blocking: false },
      { raw: "RSSMRA85Z10A562S", state: "format_warning", blocking: false },
    ]);
  });

  it("keeps the REA as text", () => {
    expectCheck("IT_REA", [
      { raw: "MI-1234567", state: "unchecked", value: "MI-1234567" },
    ]);
  });
});

describe("checkIdentifier: Poland", () => {
  it("blocks on a wrong NIP", () => {
    expectCheck("PL_NIP", [
      { raw: "2234567895", state: "valid", display: "223-456-78-95" },
      { raw: "PL 223-456-78-95", state: "valid" },
      { raw: "223-456-78-94", state: "checksum_warning", blocking: true },
      { raw: "223456789", state: "format_warning", blocking: true },
    ]);
  });

  it("blocks on a wrong REGON, 9 or 14 digits", () => {
    expectCheck("PL_REGON", [
      { raw: "123456785", state: "valid" },
      { raw: "12345678512347", state: "valid" },
      { raw: "123456786", state: "checksum_warning", blocking: true },
      { raw: "12345678512348", state: "checksum_warning", blocking: true },
      { raw: "12345678612347", state: "checksum_warning", blocking: true },
      { raw: "1234567", state: "format_warning", blocking: true },
    ]);
  });

  it("zero-pads the KRS", () => {
    expectCheck("PL_KRS", [
      { raw: "28860", state: "unchecked", value: "0000028860" },
      { raw: "12345678901", state: "format_warning", blocking: false },
    ]);
  });
});

describe("checkIdentifier: generic schemes", () => {
  it("never checks TAX_ID and takes the issuing country from the options", () => {
    const check = checkIdentifier("TAX_ID", " 1234-56 ", {
      issuingCountry: "jp",
    });
    expect(check.state).toBe("unchecked");
    expect(check.blocking).toBe(false);
    expect(check.value).toBe("1234-56");
    expect(check.issuingCountry).toBe("JP");
    expect(checkIdentifier("TAX_ID", "x").issuingCountry).toBeNull();
  });

  it("accepts anything for UNSPECIFIED", () => {
    expect(checkIdentifier("UNSPECIFIED", "").state).toBe("unchecked");
    expect(checkIdentifier("UNSPECIFIED", "anything").blocking).toBe(false);
  });

  it("uses the scheme's own country even when another is requested", () => {
    expect(
      checkIdentifier("FR_SIREN", "443061841", { issuingCountry: "DE" })
        .issuingCountry,
    ).toBe("FR");
  });
});

describe("detectBrazilianTaxIdScheme", () => {
  it("detects by shape only", () => {
    expect(detectBrazilianTaxIdScheme("11.222.333/0001-81")).toBe("BR_CNPJ");
    expect(detectBrazilianTaxIdScheme("12.ABC.345/01DE-35")).toBe("BR_CNPJ");
    expect(detectBrazilianTaxIdScheme("11.222.333/0001-82")).toBe("BR_CNPJ");
    expect(detectBrazilianTaxIdScheme("529.982.247-25")).toBe("BR_CPF");
    expect(detectBrazilianTaxIdScheme("529.982.247-26")).toBe("BR_CPF");
  });

  it("never tries CPF on 14 characters or CNPJ on 11", () => {
    expect(detectBrazilianTaxIdScheme("11222333000181")).not.toBe("BR_CPF");
    expect(detectBrazilianTaxIdScheme("52998224725")).not.toBe("BR_CNPJ");
  });

  it("returns null for anything else", () => {
    expect(detectBrazilianTaxIdScheme("")).toBeNull();
    expect(detectBrazilianTaxIdScheme(null)).toBeNull();
    expect(detectBrazilianTaxIdScheme("B12345674")).toBeNull();
    expect(detectBrazilianTaxIdScheme("1122233300018")).toBeNull();
    expect(detectBrazilianTaxIdScheme("5299822472A")).toBeNull();
  });
});

describe("identifierFromLegacyTaxId", () => {
  it("returns null for empty input", () => {
    expect(identifierFromLegacyTaxId(null)).toBeNull();
    expect(identifierFromLegacyTaxId(undefined)).toBeNull();
    expect(identifierFromLegacyTaxId("   ")).toBeNull();
  });

  it("maps a CNPJ and a CPF with their real validation state", () => {
    expect(identifierFromLegacyTaxId("11222333000181")).toEqual({
      scheme: "BR_CNPJ",
      value: "11222333000181",
      display: "11.222.333/0001-81",
      issuingCountry: "BR",
      state: "valid",
      blocking: false,
      note: null,
    });
    const cpf = identifierFromLegacyTaxId("529.982.247-25");
    expect(cpf?.scheme).toBe("BR_CPF");
    expect(cpf?.state).toBe("valid");
  });

  it("never blocks legacy data, even an invalid CNPJ or CPF", () => {
    const cnpj = identifierFromLegacyTaxId("11.222.333/0001-82");
    expect(cnpj?.scheme).toBe("BR_CNPJ");
    expect(cnpj?.state).toBe("checksum_warning");
    expect(cnpj?.blocking).toBe(false);
    const cpf = identifierFromLegacyTaxId("111.111.111-11");
    expect(cpf?.scheme).toBe("BR_CPF");
    expect(cpf?.blocking).toBe(false);
  });

  it("keeps anything else as UNSPECIFIED and unchecked", () => {
    expect(identifierFromLegacyTaxId("  FR64443061841 ")).toEqual({
      scheme: "UNSPECIFIED",
      value: "FR64443061841",
      display: "FR64443061841",
      issuingCountry: null,
      state: "unchecked",
      blocking: false,
      note: null,
    });
  });
});
