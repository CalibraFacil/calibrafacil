import { describe, expect, it } from "vitest";
import { setFormatLocale } from "@calibra-facil/shared/format";

import {
  formatSpecificationLabel,
  formatSpecificationValue,
  specificationRows,
  toSentenceCase,
} from "./lib";

describe("formatSpecificationLabel", () => {
  it("uses the curated pt-BR label when the key is known", () => {
    expect(formatSpecificationLabel("scaleDivision")).toBe("Divisão de escala");
    expect(formatSpecificationLabel("weighingRanges")).toBe(
      "Faixas de pesagem",
    );
  });

  it("humanizes unknown camelCase and snake_case keys", () => {
    expect(formatSpecificationLabel("maxOperatingPressure")).toBe(
      "Max Operating Pressure",
    );
    expect(formatSpecificationLabel("probe_length")).toBe("Probe length");
  });
});

describe("toSentenceCase", () => {
  it("drops the capitals of Title Case words but keeps acronyms, symbols and proper nouns", () => {
    expect(toSentenceCase("Unidade de Pressão")).toBe("Unidade de pressão");
    expect(toSentenceCase("Faixa Máx.")).toBe("Faixa máx.");
    expect(toSentenceCase("Diâmetro Nominal (DN)")).toBe(
      "Diâmetro nominal (DN)",
    );
    expect(toSentenceCase("Vazão Permanente (Q3)")).toBe(
      "Vazão permanente (Q3)",
    );
    expect(toSentenceCase("Classe de Exatidão (OIML R 111)")).toBe(
      "Classe de exatidão (OIML R 111)",
    );
    expect(toSentenceCase("Registro/Aprovação Inmetro")).toBe(
      "Registro/aprovação Inmetro",
    );
  });
});

describe("formatSpecificationValue", () => {
  it("renders an em dash for empty values", () => {
    expect(formatSpecificationValue(null)).toBe("—");
    expect(formatSpecificationValue(undefined)).toBe("—");
    expect(formatSpecificationValue("")).toBe("—");
    expect(formatSpecificationValue([])).toBe("—");
  });

  it("writes numbers the pt-BR way, with the unit", () => {
    expect(formatSpecificationValue(0.001, "g")).toBe("0,001 g");
    expect(formatSpecificationValue(30000, "g")).toBe("30.000 g");
    expect(formatSpecificationValue("0.0002", "g", "number")).toBe("0,0002 g");
    expect(formatSpecificationValue(220)).toBe("220");
  });

  it("keeps the digits of a decimal recorded as text in a number field, trailing zeros included", () => {
    expect(formatSpecificationValue("0.50", "bar", "number")).toBe("0,50 bar");
    expect(formatSpecificationValue("30000.0", "g", "number")).toBe(
      "30.000,0 g",
    );
    expect(formatSpecificationValue("-0.5", undefined, "number")).toBe("-0,5");
  });

  it("writes the separators of the UI's language in en", () => {
    setFormatLocale("en");
    try {
      expect(formatSpecificationValue(30000, "g")).toBe("30,000 g");
      expect(formatSpecificationValue("30000.0", "g", "number")).toBe(
        "30,000.0 g",
      );
      expect(formatSpecificationValue("0.50", "bar", "number")).toBe(
        "0.50 bar",
      );
      expect(formatSpecificationValue("1.0", undefined, "select")).toBe("1.0");
    } finally {
      setFormatLocale("pt-BR");
    }
  });

  it("gives an option only its decimal comma", () => {
    expect(formatSpecificationValue("1.0", undefined, "select")).toBe("1,0");
    expect(formatSpecificationValue("0.25", undefined, "select")).toBe("0,25");
    expect(formatSpecificationValue("Radial", undefined, "select")).toBe(
      "Radial",
    );
  });

  it("never reformats an identifier: only number fields get number formatting", () => {
    // An Inmetro registration is text, whatever it looks like.
    expect(formatSpecificationValue("00123", undefined, "text")).toBe("00123");
    expect(formatSpecificationValue("12345678", undefined, "text")).toBe(
      "12345678",
    );
    expect(formatSpecificationValue("1.5", undefined, "text")).toBe("1.5");
    expect(formatSpecificationValue(12345678, undefined, "text")).toBe(
      "12345678",
    );
    // A key outside the blueprint (no type): a string stays as typed.
    expect(formatSpecificationValue("00123")).toBe("00123");
    expect(formatSpecificationValue("12345678")).toBe("12345678");
  });

  it("keeps text as typed and names nested values instead of printing JSON", () => {
    expect(formatSpecificationValue("Portaria Inmetro nº 157/2022")).toBe(
      "Portaria Inmetro nº 157/2022",
    );
    expect(formatSpecificationValue({ min: 0, max: 220.5 })).toBe(
      "Min: 0 · Max: 220,5",
    );
    expect(formatSpecificationValue(true)).toBe("Sim");
  });
});

describe("specificationRows", () => {
  it("orders by the type's catalog and adds the catalog unit", () => {
    expect(
      specificationRows("balanca-digital", {
        portaria: "Portaria 157",
        resolution: 0.001,
        capacity: 620,
      }),
    ).toEqual([
      { key: "capacity", label: "Capacidade máxima", value: "620 g" },
      { key: "resolution", label: "Resolução (d)", value: "0,001 g" },
      { key: "portaria", label: "Portaria", value: "Portaria 157" },
    ]);
  });

  it("shows a manometer's range in the unit stored on the asset", () => {
    expect(
      specificationRows("manometro", {
        rangeMin: 0,
        rangeMax: 150,
        pressureUnit: "psi",
      }),
    ).toEqual([
      { key: "rangeMin", label: "Faixa mín.", value: "0 psi" },
      { key: "rangeMax", label: "Faixa máx.", value: "150 psi" },
      { key: "pressureUnit", label: "Unidade de pressão", value: "psi" },
    ]);
  });

  it("shows a dynamometer's capacity in its force unit, and none when absent", () => {
    expect(
      specificationRows("dinamometro", {
        capacity: 5,
        resolution: 0.01,
        forceUnit: "kN",
      }).map((row) => row.value),
    ).toEqual(["5 kN", "0,01 kN", "kN"]);
    expect(
      specificationRows("dinamometro", { capacity: 500 }).map(
        (row) => row.value,
      ),
    ).toEqual(["500"]);
  });

  it("labels the hydrometer and gas meter fields the catalog added", () => {
    expect(
      specificationRows("hidrometro", {
        measurementPrinciple: "Woltmann",
        connectionThread: '3/4"',
      }),
    ).toEqual([
      {
        key: "measurementPrinciple",
        label: "Princípio de medição",
        value: "Woltmann",
      },
      { key: "connectionThread", label: "Rosca de conexão", value: '3/4"' },
    ]);
    expect(
      specificationRows("medidor-gas", { technology: "diafragma" })[0]?.label,
    ).toBe("Tecnologia de medição");
  });

  it("keeps an Inmetro registration exactly as recorded (text), at any length", () => {
    expect(
      specificationRows("balanca-digital", {
        inmetroRegistration: "00123",
      }).map((row) => row.value),
    ).toEqual(["00123"]);
    expect(
      specificationRows("hidrometro", {
        inmetroRegistration: "12345678",
      }).map((row) => row.value),
    ).toEqual(["12345678"]);
  });

  it("reads labels, types and units from the blueprint the API sent, before the catalog", () => {
    const definition = [
      { key: "rangeMax", label: "Faixa Máx.", type: "number", unit: "bar" },
      { key: "pressureUnit", label: "Unidade de Pressão", type: "select" },
      { key: "accuracyClass", label: "Classe de Exatidão", type: "select" },
      {
        key: "inmetroRegistration",
        label: "Registro/Aprovação Inmetro",
        type: "text",
      },
    ];
    expect(
      specificationRows(
        "manometro",
        {
          inmetroRegistration: "00123",
          accuracyClass: "1.0",
          rangeMax: 150,
          pressureUnit: "psi",
        },
        { definition },
      ),
    ).toEqual([
      // The stored pressureUnit wins over the blueprint's default "bar".
      { key: "rangeMax", label: "Faixa máx.", value: "150 psi" },
      { key: "pressureUnit", label: "Unidade de pressão", value: "psi" },
      { key: "accuracyClass", label: "Classe de exatidão", value: "1,0" },
      {
        key: "inmetroRegistration",
        label: "Registro/aprovação Inmetro",
        value: "00123",
      },
    ]);
  });

  it("shows a manometer's range with no unit when none is stored, not the blueprint's default", () => {
    expect(
      specificationRows(
        "manometro",
        { rangeMax: 10 },
        {
          definition: [
            {
              key: "rangeMax",
              label: "Faixa Máx.",
              type: "number",
              unit: "bar",
            },
          ],
        },
      ).map((row) => row.value),
    ).toEqual(["10"]);
  });

  it("writes a scale's capacity in its base unit, not the blueprint's gram", () => {
    const definition = [
      {
        key: "capacity",
        label: "Capacidade Máxima",
        type: "number",
        unit: "g",
      },
    ];
    expect(
      specificationRows(
        "balanca-digital",
        { capacity: 30 },
        { definition, baseMeasurementUnit: "kg" },
      ).map((row) => row.value),
    ).toEqual(["30 kg"]);
    expect(
      specificationRows(
        "balanca-digital",
        { capacity: 30000 },
        { definition, baseMeasurementUnit: "g" },
      ).map((row) => row.value),
    ).toEqual(["30.000 g"]);
  });

  it("falls back to the bare value for an unknown type", () => {
    expect(specificationRows("desconhecido", { capacity: 1.5 })).toEqual([
      { key: "capacity", label: "Capacidade", value: "1,5" },
    ]);
  });
});
