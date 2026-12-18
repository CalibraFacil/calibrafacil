import { describe, expect, it } from "vitest";

import {
  type MethodInputFieldLike,
  type SpecificationFieldLike,
  denormalizeSpecificationsForDisplay,
  denormalizeMethodDataForDisplay,
  dominantKindForAssetType,
  normalizeMethodDataForStorage,
  normalizeRangeSpecsForStorage,
  normalizeSpecificationsForStorage,
  resolveDisplayUnit,
} from "./index";
import {} from "../mass-units";

const thermoDefinition: SpecificationFieldLike[] = [
  { key: "faixaMax", type: "number", unit: "°C" },
  { key: "umidadeMax", type: "number", unit: "%RH" },
  { key: "faixas", type: "weighing_ranges", unit: "°C" },
];

describe("kind-aware specification normalization (°F base)", () => {
  it("affine-converts temperature, leaves humidity untouched", () => {
    const stored = normalizeSpecificationsForStorage(
      { faixaMax: 212, umidadeMax: 80 },
      thermoDefinition,
      "°F",
    );

    expect(stored.specifications?.faixaMax).toBe("100");
    expect(stored.specifications?.umidadeMax).toBe(80);
    expect(stored.conversions.some((c) => c.fieldPath === "umidadeMax")).toBe(
      false,
    );

    const back = denormalizeSpecificationsForDisplay(
      stored.specifications,
      thermoDefinition,
      "°F",
    );
    expect(back?.faixaMax).toBe("212");
    expect(back?.umidadeMax).toBe(80);
  });
});

describe("range specs: bounds absolute, resolution delta (°F base)", () => {
  it("converts bounds affine and resolution factor-only", () => {
    const stored = normalizeRangeSpecsForStorage(
      [{ label: "faixa", min: 32, max: 212, resolution: 0.1 }],
      "°F",
    );
    const range = Array.isArray(stored.value) ? stored.value[0] : null;
    expect(range).toBeTruthy();
    expect(range.min).toBe("0");
    expect(range.max).toBe("100");
    expect(range.resolution).toBe("0.05555555555555555555555555555555556");
    expect(range.rangeUnit).toBe("°C");
    expect(range.resolutionUnit).toBe("°C");
  });
});

describe("method data normalization", () => {
  const fields: MethodInputFieldLike[] = [
    {
      key: "leituras",
      type: "table",
      columns: [
        { key: "indicacao", type: "number", unit: "°C" },
        { key: "umidade", type: "number", unit: "%RH" },
      ],
    },
  ];

  it("converts same-kind columns, leaves other-kind columns", () => {
    const stored = normalizeMethodDataForStorage(
      { leituras: [{ indicacao: 212, umidade: 55 }] },
      fields,
      "°F",
    );
    const rows = stored.data?.leituras;
    const row = Array.isArray(rows) ? rows[0] : null;
    expect(row.indicacao).toBe("100");
    expect(row.umidade).toBe(55);

    const back = denormalizeMethodDataForDisplay(stored.data, fields, "°F");
    const backRows = back?.leituras;
    const backRow = Array.isArray(backRows) ? backRows[0] : null;
    expect(backRow.indicacao).toBe("212");
    expect(backRow.umidade).toBe(55);
  });

  it("converts delta-valued scalar inputs factor-only, absolute inputs affine", () => {
    const deltaFields: MethodInputFieldLike[] = [
      {
        key: "indicacao",
        type: "number",
        unit: "°C",
        quantityKind: "indication",
      },
      {
        key: "incerteza_padrao",
        type: "number",
        unit: "°C",
        quantityKind: "uncertainty",
      },
    ];

    const stored = normalizeMethodDataForStorage(
      { indicacao: 212, incerteza_padrao: 0.1 },
      deltaFields,
      "°F",
    );
    expect(stored.data?.indicacao).toBe("100");
    expect(stored.data?.incerteza_padrao).toBe(
      "0.05555555555555555555555555555555556",
    );

    const back = denormalizeMethodDataForDisplay(
      stored.data,
      deltaFields,
      "°F",
    );
    expect(back?.indicacao).toBe("212");
    expect(back?.incerteza_padrao).toBe(
      "0.100000000000000000000000000000000008",
    );
  });

  it("converts delta-valued table columns factor-only", () => {
    const tableFields: MethodInputFieldLike[] = [
      {
        key: "pontos",
        type: "table",
        columns: [
          { key: "indicacao", type: "number", unit: "°C" },
          {
            key: "resolucao",
            type: "number",
            unit: "°C",
            quantityKind: "resolution",
          },
        ],
      },
    ];

    const stored = normalizeMethodDataForStorage(
      { pontos: [{ indicacao: 212, resolucao: 0.1 }] },
      tableFields,
      "°F",
    );
    const row = Array.isArray(stored.data?.pontos)
      ? stored.data.pontos[0]
      : null;
    expect(row.indicacao).toBe("100");
    expect(row.resolucao).toBe("0.05555555555555555555555555555555556");
  });

  it("is byte-identical for mass regardless of quantityKind", () => {
    const massFields: MethodInputFieldLike[] = [
      { key: "leitura", type: "number", unit: "g", quantityKind: "indication" },
      { key: "u", type: "number", unit: "g", quantityKind: "uncertainty" },
    ];
    const stored = normalizeMethodDataForStorage(
      { leitura: 1.5, u: 0.002 },
      massFields,
      "kg",
    );
    expect(stored.data?.leitura).toBe("1500");
    expect(stored.data?.u).toBe("2");
  });
});

describe("mass golden-value regression", () => {
  const massDefinition: SpecificationFieldLike[] = [
    { key: "capacidade", type: "number", unit: "g" },
  ];

  it("stores kg specs as grams and round-trips", () => {
    const stored = normalizeSpecificationsForStorage(
      { capacidade: 1.5 },
      massDefinition,
      "kg",
    );
    expect(stored.specifications?.capacidade).toBe("1500");

    const back = denormalizeSpecificationsForDisplay(
      stored.specifications,
      massDefinition,
      "kg",
    );
    expect(back?.capacidade).toBe("1.5");
  });
});

describe("helpers", () => {
  it("resolveDisplayUnit returns base only for same kind", () => {
    expect(resolveDisplayUnit("kg", "g")).toBe("kg");
    expect(resolveDisplayUnit("kg", "mm")).toBe("mm");
    expect(resolveDisplayUnit("kg", null)).toBeUndefined();
    expect(resolveDisplayUnit(null, "g")).toBe("g");
  });

  it("dominantKindForAssetType picks the most common kind", () => {
    expect(dominantKindForAssetType(thermoDefinition)).toBe("temperature");
    expect(
      dominantKindForAssetType([{ key: "x", type: "weighing_ranges" }]),
    ).toBe("mass");
    expect(dominantKindForAssetType([{ key: "x", type: "text" }])).toBeNull();
  });
});
