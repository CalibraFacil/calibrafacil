import { describe, expect, it } from "vitest";

import { familyPattern, familyStem, approvalName, pamPdfUrl } from "./keys";
import {
  convertPlateMass,
  minimumLoadInE,
  modelDisplayName,
  plateSuggestions,
} from "./plate";

describe("plate suggestions", () => {
  it("says a range and never offers it to take", () => {
    const suggestions = plateSuggestions({
      classes: ["III"],
      max: { from: 50000, to: 250000, unit: "kg" },
      e: { from: 5, unit: "kg" },
      dEqualsE: true,
      n: { to: 10000, unit: "" },
      minLoad: "20.e",
      temperature: { from: -10, to: 40 },
    });
    expect(suggestions.map((suggestion) => suggestion.key)).toEqual([
      "class",
      "max",
      "e",
      "d",
      "min",
      "n",
      "temperature",
    ]);
    expect(suggestions.find((s) => s.key === "class")?.take).toEqual({
      value: "III",
    });
    for (const key of ["max", "e", "d", "min", "n", "temperature"]) {
      expect(suggestions.find((s) => s.key === key)?.take, key).toBeUndefined();
    }
  });

  it("offers an exact value with its unit", () => {
    const [max] = plateSuggestions({ max: { from: 220, to: 220, unit: "g" } });
    expect(max?.take).toEqual({ value: 220, unit: "g" });
  });

  it("offers no class when the act approves several", () => {
    const [classes] = plateSuggestions({ classes: ["I", "II"] });
    expect(classes).toEqual({ key: "class", text: "I / II" });
  });

  it("offers a hand-made row's own fields", () => {
    expect(
      plateSuggestions({
        fields: { capacity: 51 },
        fieldUnits: { capacity: "g" },
      }),
    ).toEqual([
      {
        key: "capacity",
        bound: { from: 51, to: 51, unit: "g" },
        take: { value: 51, unit: "g" },
      },
    ]);
  });

  it("gives nothing for no plate", () => {
    expect(plateSuggestions(null)).toEqual([]);
    expect(plateSuggestions({})).toEqual([]);
  });
});

describe("names and units", () => {
  it("shows a family by its fixed part", () => {
    expect(familyStem("VTX-xxx")).toBe("VTX");
    expect(familyStem("LAxxx/A")).toBe("LA…/A");
    expect(modelDisplayName("VTX-xxx", true)).toBe("VTX…");
    expect(modelDisplayName("9094", false)).toBe("9094");
    expect(modelDisplayName("INPSC-XXXX-ID-12B 4.0", true)).toBe(
      "INPSC-…-ID-12B 4.0",
    );
  });

  it("builds a family's pattern", () => {
    expect(familyPattern("VTX-xxx", true)).toBe("^vtx[a-z0-9]*$");
    expect(familyPattern("M", true)).toBe("^m[0-9][a-z0-9]*$");
    expect(familyPattern("xx", true)).toBeNull();
  });

  it("names the act and its PDF", () => {
    expect(approvalName(236, 1994)).toBe("Portaria Inmetro 236/1994");
    expect(pamPdfUrl(8894)).toBe(
      "http://sistema-sil.inmetro.gov.br/pam/PAM008894.pdf",
    );
  });

  it("converts mass units and reads a minimum load in e", () => {
    expect(convertPlateMass(50, "kg", "g")).toBe(50000);
    expect(convertPlateMass(0.1, "g", "mg")).toBe(100);
    expect(convertPlateMass(1, "kg", "N")).toBeNull();
    expect(minimumLoadInE("20.e")).toBe(20);
    expect(minimumLoadInE("20 e1")).toBe(20);
    expect(minimumLoadInE("0,5 g")).toBeNull();
  });
});

describe("brand display", () => {
  it("title-cases a brand printed in capitals and keeps short acronyms", async () => {
    const { titleCaseBrand } = await import("./brands");
    expect(titleCaseBrand("BM BALANÇAS")).toBe("BM Balanças");
    expect(titleCaseBrand("INOVE")).toBe("Inove");
    expect(titleCaseBrand("UPX")).toBe("UPX");
    expect(titleCaseBrand("Mettler Toledo")).toBe("Mettler Toledo");
  });
});
