import { i18n } from "@lingui/core";
import type { MessageDescriptor } from "@lingui/core";
import { msg, t } from "@lingui/core/macro";
import {
  decimalSeparator,
  formatLocale,
  formatNumber,
} from "@calibra-facil/shared/format";
import { unitKind } from "@calibra-facil/shared/units";
import { SPEC_CATALOG, type SpecField } from "./spec-catalog";

/** A plain decimal written as text ("0.001"): shown with the UI's decimal separator. */
const DECIMAL_TEXT = /^-?\d+(\.\d+)?$/;

/** The part of a blueprint field the rail reads (`assetTypeDefinition` of the response). */
export type SpecDefinitionField = {
  key: string;
  label: string;
  type: string;
  unit?: string | null;
};

/**
 * A specification value as the customer reads it: the field's unit after a
 * number, "—" for an empty value, "Sim"/"Não" for a flag, and a nested record
 * as "rótulo: valor" pairs instead of raw JSON.
 *
 * `type` decides the formatting. Only a `number` field gets number formatting
 * in the UI's language (pt-BR: decimal comma, thousands dot): a `text` value
 * is an identifier ("00123", "12345678") and stays exactly as recorded, and a
 * `select` keeps its option except for the decimal separator of a decimal
 * ("1.0" → "1,0" in pt-BR). Without a
 * type (a key outside the blueprint) a stored string stays as typed.
 */
export function formatSpecificationValue(
  value: unknown,
  unit?: string,
  type?: string,
): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "—";
    if (type === "text") return String(value);
    // Every decimal the lab recorded (a resolution of 0,0001 g stays so).
    const text = formatNumber(value, { maxDecimals: 10 });
    return unit ? `${text} ${unit}` : text;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") return "—";
    if (type === "number" && DECIMAL_TEXT.test(trimmed)) {
      // Keep the digits as recorded: trailing zeros are significant (a
      // resolution "0.50" reads "0,50" in pt-BR, not "0,5"). Only the
      // separators change, to the UI's language.
      const [integer = "", fraction] = trimmed.split(".");
      const grouped = formatNumber(Number(integer), { maxDecimals: 0 });
      const sign = integer.startsWith("-") && grouped[0] !== "-" ? "-" : "";
      const text =
        fraction === undefined
          ? `${sign}${grouped}`
          : `${sign}${grouped}${decimalSeparator()}${fraction}`;
      return unit ? `${text} ${unit}` : text;
    }
    if (type === "select" && DECIMAL_TEXT.test(trimmed)) {
      // An option such as the accuracy class "1.0": the UI's decimal
      // separator, no grouping.
      return trimmed.replace(".", decimalSeparator());
    }
    return trimmed;
  }
  if (typeof value === "boolean") return value ? t`Sim` : t`Não`;
  if (Array.isArray(value)) {
    if (value.length === 0) return "—";
    return value
      .map((item) => formatSpecificationValue(item, unit, type))
      .join("; ");
  }
  if (typeof value === "object") {
    const entries = Object.entries(value);
    if (entries.length === 0) return "—";
    return entries
      .map(
        ([key, item]) =>
          `${formatSpecificationLabel(key)}: ${formatSpecificationValue(item)}`,
      )
      .join(" · ");
  }
  return String(value);
}

/** Words that keep their capital letter when a Title Case label drops to sentence case. */
const KEEP_CAPITAL = new Set(["Inmetro"]);

/**
 * "Unidade de Pressão" → "Unidade de pressão": the lab's blueprint labels are
 * Title Case, the portal writes sentence case. Only a plain capitalised word
 * after the first drops its capital; acronyms (DN, OIML), symbols ("(Q3)",
 * "(d)") and proper nouns stay.
 */
export function toSentenceCase(label: string): string {
  const parts = label.trim().split(/([\s/:]+)/);
  let first = true;
  return parts
    .map((part) => {
      if (part === "" || /^[\s/:]+$/.test(part)) return part;
      const isFirst = first;
      first = false;
      if (isFirst || KEEP_CAPITAL.has(part)) return part;
      return /^\p{Lu}\p{Ll}+\.?$/u.test(part)
        ? part.charAt(0).toLocaleLowerCase(formatLocale()) + part.slice(1)
        : part;
    })
    .join("");
}

type RowField = {
  label: string | undefined;
  type: string | undefined;
  unit: string | undefined;
};

/**
 * The rail's rows, in the instrument type's own order: the blueprint the API
 * sent (`definition`) when there is one, else the fallback catalog, then any
 * other stored key. A field reads its label, type and unit from the blueprint;
 * the stored sibling unit of a `unitFrom` field (a manometer's `pressureUnit`)
 * always wins over the blueprint's default unit, and a value of the asset's
 * base quantity is written in its `baseMeasurementUnit` (a scale kept in kg).
 */
export function specificationRows(
  assetTypeSlug: string | null | undefined,
  specifications: Record<string, unknown> | null | undefined,
  source: {
    definition?: ReadonlyArray<SpecDefinitionField> | null;
    baseMeasurementUnit?: string | null;
  } = {},
): Array<{ key: string; label: string; value: string }> {
  if (!specifications) return [];
  const catalog = (assetTypeSlug && SPEC_CATALOG[assetTypeSlug]) || {};
  const definition = new Map(
    (source.definition ?? []).map((field) => [field.key, field]),
  );
  const ordered =
    definition.size > 0 ? [...definition.keys()] : Object.keys(catalog);
  const keys = [
    ...ordered.filter((key) => key in specifications),
    ...Object.keys(specifications).filter((key) => !ordered.includes(key)),
  ];
  return keys.map((key) => {
    const field = resolveField(
      key,
      definition.get(key),
      catalog[key],
      specifications,
      source.baseMeasurementUnit,
    );
    return {
      key,
      label: field.label
        ? toSentenceCase(field.label)
        : formatSpecificationLabel(key),
      value: formatSpecificationValue(
        specifications[key],
        field.unit,
        field.type,
      ),
    };
  });
}

function resolveField(
  key: string,
  defined: SpecDefinitionField | undefined,
  fallback: SpecField | undefined,
  specifications: Record<string, unknown>,
  baseMeasurementUnit: string | null | undefined,
): RowField {
  const type = defined?.type ?? fallback?.type;
  const known = specificationLabels[key];
  const label =
    defined?.label ??
    (fallback ? i18n._(fallback.label) : undefined) ??
    (known ? i18n._(known) : undefined);
  if (fallback?.unitFrom) {
    // The unit the lab stored on the asset, or none: never the default.
    return { label, type, unit: storedUnit(fallback, specifications) };
  }
  const fixed = defined?.unit ?? fallback?.unit ?? undefined;
  return { label, type, unit: inBaseUnit(fixed, baseMeasurementUnit) };
}

/** The unit stored in the sibling field a `unitFrom` field names. */
function storedUnit(
  field: SpecField,
  specifications: Record<string, unknown>,
): string | undefined {
  if (!field.unitFrom) return undefined;
  const stored = specifications[field.unitFrom];
  return typeof stored === "string" && stored.trim() !== ""
    ? stored.trim()
    : undefined;
}

/**
 * The API writes a field of the asset's base quantity in its base unit
 * (`denormalizeSpecificationsForDisplay`), so a blueprint unit of "g" on a
 * scale kept in kg shows kg.
 */
function inBaseUnit(
  unit: string | undefined,
  baseMeasurementUnit: string | null | undefined,
): string | undefined {
  if (!unit || !baseMeasurementUnit) return unit;
  const kind = unitKind(unit);
  return kind !== null && kind === unitKind(baseMeasurementUnit)
    ? baseMeasurementUnit
    : unit;
}

const specificationLabels: Record<string, MessageDescriptor> = {
  capacity: msg`Capacidade`,
  humidityRangeMax: msg`Faixa de umidade máx.`,
  humidityRangeMin: msg`Faixa de umidade mín.`,
  humidityResolution: msg`Resolução de umidade`,
  immersionDepth: msg`Profundidade de imersão`,
  immersionType: msg`Tipo de imersão`,
  instrumentType: msg`Tipo`,
  jawType: msg`Tipo de bico`,
  linearity: msg`Linearidade`,
  rangeMax: msg`Faixa máx.`,
  rangeMin: msg`Faixa mín.`,
  repeatability: msg`Repetitividade`,
  resolution: msg`Resolução`,
  scaleDivision: msg`Divisão de escala`,
  tempRangeMax: msg`Faixa de temperatura máx.`,
  tempRangeMin: msg`Faixa de temperatura mín.`,
  tempResolution: msg`Resolução de temperatura`,
  weighingRanges: msg`Faixas de pesagem`,
};

export function formatSpecificationLabel(key: string): string {
  const known = specificationLabels[key];
  if (known) return i18n._(known);
  return key
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^./, (character) => character.toLocaleUpperCase(formatLocale()));
}
