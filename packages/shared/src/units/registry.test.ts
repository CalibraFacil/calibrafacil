import { describe, expect, it } from "vitest";

import {
  type QuantityKind,
  CANONICAL_BY_KIND,
  MEASUREMENT_UNITS,
  canonicalUnitFor,
  isMeasurementUnit,
  unitKind,
  unitsForKind,
} from "./registry";
import { convertDecimal, decimalsForResolution } from "./convert";
import { normalizeUnitToken } from "./registry";

describe("registry membership", () => {
  it("recognizes every canonical unit", () => {
    for (const unit of MEASUREMENT_UNITS) {
      expect(isMeasurementUnit(unit)).toBe(true);
      expect(unitKind(unit)).not.toBeNull();
    }
  });

  it("canonical unit belongs to its own kind", () => {
    const kinds: QuantityKind[] = [
      "mass",
      "length",
      "temperature",
      "pressure",
      "volume",
      "time",
      "torque",
      "humidity",
      "force",
      "voltage",
      "current",
      "resistance",
      "frequency",
    ];
    for (const kind of kinds) {
      const canonical = canonicalUnitFor(kind);
      expect(unitKind(canonical)).toBe(kind);
      expect(CANONICAL_BY_KIND[kind]).toBe(canonical);
      expect(convertDecimal("1", canonical, canonical)).toBe("1");
    }
  });

  it("unitsForKind only returns same-kind units", () => {
    expect(unitsForKind("mass")).toEqual(["mg", "g", "kg"]);
    expect(unitsForKind("humidity")).toEqual(["%RH"]);
    expect(unitsForKind("length")).toEqual(["µm", "mm", "cm", "m"]);
    expect(unitsForKind("volume")).toEqual(["µL", "mL", "L", "m³"]);
    expect(unitsForKind("force")).toEqual(["N", "kN", "kgf"]);
    expect(unitsForKind("voltage")).toEqual(["µV", "mV", "V", "kV"]);
    expect(unitsForKind("current")).toEqual(["µA", "mA", "A"]);
    expect(unitsForKind("resistance")).toEqual(["Ω", "kΩ", "MΩ"]);
    expect(unitsForKind("frequency")).toEqual(["Hz", "kHz", "MHz", "rpm"]);
    for (const unit of unitsForKind("pressure")) {
      expect(unitKind(unit)).toBe("pressure");
    }
  });

  it("keeps electrical dimensions separate (volt/ampere/ohm never convert)", () => {
    expect(unitKind("V")).toBe("voltage");
    expect(unitKind("A")).toBe("current");
    expect(unitKind("Ω")).toBe("resistance");
    expect(convertDecimal("1", "V", "A")).toBeNull();
    expect(convertDecimal("1", "A", "Ω")).toBeNull();
    expect(convertDecimal("1", "Ω", "V")).toBeNull();
  });
});

describe("exact conversion by rational factors", () => {
  const terminating: Array<[string, string, string, string]> = [
    ["mg", "kg", "1234.5", "0.0012345"],
    ["µm", "m", "9.87", "0.00000987"],
    ["mL", "L", "250", "0.25"],
    ["m³", "L", "1.5", "1500"],
    ["min", "h", "90", "1.5"],
    ["kgf·m", "N·m", "4.4", "43.14926"],
    ["kgf", "N", "5", "49.03325"],
    ["mV", "kV", "1234.5", "0.0012345"],
    ["mA", "A", "250", "0.25"],
    ["kΩ", "MΩ", "47", "0.047"],
    ["rpm", "Hz", "3000", "50"],
    ["mmHg", "kPa", "760", "101.3250144354"],
  ];

  it.each(terminating)(
    "converts %s to %s exactly (%s → %s) and back",
    (from, to, value, expected) => {
      expect(convertDecimal(value, from, to)).toBe(expected);
      expect(convertDecimal(expected, to, from)).toBe(value);
    },
  );

  it("rounds a repeating result to 34 significant digits", () => {
    expect(convertDecimal("3.2", "bar", "psi")).toBe(
      "46.41207607366694884935712894438207",
    );
    expect(convertDecimal("1", "Hz", "rpm")).toBe("60");
    expect(convertDecimal("1", "rpm", "Hz")).toBe(
      "0.01666666666666666666666666666666667",
    );
  });

  it("returns null across kinds and for unknown tokens", () => {
    expect(convertDecimal("1", "g", "mm")).toBeNull();
    expect(convertDecimal("1", "°C", "kPa")).toBeNull();
    expect(convertDecimal("1", "g", "furlong")).toBeNull();
    expect(convertDecimal("1", "g", "mm", "delta")).toBeNull();
    expect(convertDecimal("1,5", "g", "kg")).toBeNull();
  });
});

describe("affine temperature", () => {
  it("converts absolute values with offsets", () => {
    expect(convertDecimal("25", "°C", "°F")).toBe("77");
    expect(convertDecimal("0", "°C", "K")).toBe("273.15");
    expect(convertDecimal("77", "°F", "°C")).toBe("25");
    expect(convertDecimal("273.15", "K", "°C")).toBe("0");
    expect(convertDecimal("20", "°F", "°C")).toBe(
      "-6.666666666666666666666666666666667",
    );
  });

  it("converts deltas factor-only (no offset)", () => {
    expect(convertDecimal("0.1", "°C", "°F", "delta")).toBe("0.18");
    expect(convertDecimal("1", "K", "°C", "delta")).toBe("1");
  });

  it("caps display decimals from a delta-converted resolution", () => {
    expect(decimalsForResolution(0.1, "°C", "°F")).toBe(2);
    expect(decimalsForResolution(0.1, "°C", "°C")).toBe(1);
    expect(decimalsForResolution(0.5)).toBe(1);
    expect(decimalsForResolution(0)).toBeNull();
  });
});

describe("normalizeUnitToken pitfalls", () => {
  const cases: Array<[string, string | null]> = [
    ["KG", "kg"],
    ["Kg", "kg"],
    ["g ", "g"],
    ["um", "µm"],
    ["uL", "µL"],
    ["ml", "mL"],
    ["m³", "m³"],
    ["m3", "m³"],
    ["M3", "m³"],
    ["m^3", "m³"],
    ["ºC", "°C"],
    ["°C", "°C"],
    ["C", "°C"],
    ["celsius", "°C"],
    ["F", "°F"],
    ["K", "K"],
    ["kelvin", "K"],
    ["kgf/cm2", "kgf/cm²"],
    ["kgf/cm^2", "kgf/cm²"],
    ["N.m", "N·m"],
    ["Nm", "N·m"],
    ["%UR", "%RH"],
    ["%RH", "%RH"],
    ["N", "N"],
    ["kgf", "kgf"],
    ["newton", "N"],
    ["KN", "kN"],
    ["mV", "mV"],
    ["volt", "V"],
    ["a", "A"],
    ["amp", "A"],
    ["ohm", "Ω"],
    ["Ω", "Ω"],
    ["kΩ", "kΩ"],
    ["MΩ", "MΩ"],
    ["megohm", "MΩ"],
    ["hz", "Hz"],
    ["RPM", "rpm"],
    ["%", null],
    ["µm/(m·K)", null],
    ["", null],
    ["nonsense", null],
  ];

  it.each(cases)("normalizes %s -> %s", (input, expected) => {
    expect(normalizeUnitToken(input)).toBe(expected);
  });

  it("bare percent and composite tokens have no kind", () => {
    expect(unitKind("%")).toBeNull();
    expect(unitKind("µm/(m·K)")).toBeNull();
  });

  it("accepts every token used by the asset-type seeds verbatim", () => {
    const seedTokens: Array<[string, string | null]> = [
      ["mm", "mm"],
      ["bar", "bar"],
      ["N·m", "N·m"],
      ["°C", "°C"],
      ["s", "s"],
      ["g", "g"],
      ["µL", "µL"],
      ["%RH", "%RH"],
      ["kgf/cm²", "kgf/cm²"],
      ["µm/(m·K)", null],
      ["N", "N"],
      ["V", "V"],
      ["A", "A"],
      ["MΩ", "MΩ"],
      ["rpm", "rpm"],
      ["mmHg", "mmHg"],
      ["m³", "m³"],
      ["L", "L"],
      ["mL", "mL"],
      ["m", "m"],
      ["kN", "kN"],
    ];
    for (const [token, expected] of seedTokens) {
      expect(normalizeUnitToken(token)).toBe(expected);
    }
  });
});
