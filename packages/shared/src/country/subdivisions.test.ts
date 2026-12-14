import { describe, expect, it } from "vitest";
import {
  findSubdivision,
  SUBDIVISION_SOURCES,
  SUBDIVISIONS,
  spanishProvinceFromPostalCode,
  subdivisionFromBrazilianState,
  subdivisionShort,
  subdivisionsFor,
} from "./subdivisions";

describe("SUBDIVISIONS", () => {
  it.each([
    ["BR", 27],
    ["MX", 32],
    ["CA", 13],
    ["US", 59],
    ["ES", 52],
    ["IT", 110],
    ["IE", 26],
    ["PT", 20],
    ["GB", 4],
  ])("%s has %i entries", (country, count) => {
    expect(subdivisionsFor(country)).toHaveLength(count);
  });

  it("uses unique codes prefixed with the country and a short suffix", () => {
    for (const [country, list] of Object.entries(SUBDIVISIONS)) {
      const codes = (list ?? []).map((subdivision) => subdivision.code);
      expect(new Set(codes).size).toBe(codes.length);
      for (const subdivision of list ?? []) {
        expect(subdivision.code).toBe(`${country}-${subdivision.short}`);
        expect(subdivision.name.trim()).not.toBe("");
      }
      expect(SUBDIVISION_SOURCES[country]).toBeTruthy();
    }
  });

  it("includes DC, the territories and the military codes for the US", () => {
    const shorts = subdivisionsFor("US").map(
      (subdivision) => subdivision.short,
    );
    for (const short of [
      "DC",
      "PR",
      "GU",
      "VI",
      "AS",
      "MP",
      "AA",
      "AE",
      "AP",
    ]) {
      expect(shorts).toContain(short);
    }
  });

  it("follows the 2026 Sardinian sigle for Italy", () => {
    expect(findSubdivision("IT", "SU")?.name).toBe("Sulcis Iglesiente");
    expect(findSubdivision("IT", "OT")?.name).toBe("Gallura Nord-Est Sardegna");
    expect(findSubdivision("IT", "VS")?.name).toBe("Medio Campidano");
    expect(findSubdivision("IT", "OG")?.name).toBe("Ogliastra");
  });

  it("includes the Azores and Madeira for Portugal", () => {
    expect(findSubdivision("PT", "PT-20")?.name).toContain("Açores");
    expect(findSubdivision("PT", "30")?.name).toContain("Madeira");
  });

  it("returns an empty list for a country without subdivisions", () => {
    expect(subdivisionsFor("FR")).toEqual([]);
    expect(subdivisionsFor(null)).toEqual([]);
  });
});

describe("subdivisionFromBrazilianState", () => {
  it("maps a UF to its ISO code, case and space insensitive", () => {
    expect(subdivisionFromBrazilianState("sp ")).toBe("BR-SP");
    expect(subdivisionFromBrazilianState("DF")).toBe("BR-DF");
    expect(subdivisionFromBrazilianState("br-rj")).toBe("BR-RJ");
  });

  it("returns null for anything that is not one of the 27 UFs", () => {
    expect(subdivisionFromBrazilianState("XX")).toBeNull();
    expect(subdivisionFromBrazilianState("São Paulo")).toBeNull();
    expect(subdivisionFromBrazilianState("")).toBeNull();
    expect(subdivisionFromBrazilianState(null)).toBeNull();
    expect(subdivisionFromBrazilianState(undefined)).toBeNull();
  });
});

describe("subdivisionShort", () => {
  it("returns the short form of a known code", () => {
    expect(subdivisionShort("BR-SP")).toBe("SP");
    expect(subdivisionShort("US-AA")).toBe("AA");
    expect(subdivisionShort("ES-GC")).toBe("GC");
    expect(subdivisionShort("MX-CMX")).toBe("CMX");
  });

  it("falls back to the part after the dash", () => {
    expect(subdivisionShort("FR-75C")).toBe("75C");
    expect(subdivisionShort("SP")).toBe("SP");
  });
});

describe("findSubdivision", () => {
  it("finds by code or short form", () => {
    expect(findSubdivision("CA", "qc")?.code).toBe("CA-QC");
    expect(findSubdivision("ca", "CA-ON")?.name).toBe("Ontario");
    expect(findSubdivision("CA", "XX")).toBeNull();
    expect(findSubdivision("CA", "")).toBeNull();
  });
});

describe("spanishProvinceFromPostalCode", () => {
  it("derives the province from the first two digits", () => {
    expect(spanishProvinceFromPostalCode("28014")).toBe("ES-M");
    expect(spanishProvinceFromPostalCode("35001")).toBe("ES-GC");
    expect(spanishProvinceFromPostalCode("01001")).toBe("ES-VI");
    expect(spanishProvinceFromPostalCode("52001")).toBe("ES-ML");
  });

  it("returns null outside the 01-52 range", () => {
    expect(spanishProvinceFromPostalCode("53000")).toBeNull();
    expect(spanishProvinceFromPostalCode("00100")).toBeNull();
    expect(spanishProvinceFromPostalCode("2801")).toBeNull();
    expect(spanishProvinceFromPostalCode(null)).toBeNull();
  });
});
