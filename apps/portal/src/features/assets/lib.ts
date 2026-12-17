import {
  assetTypeFieldLabel,
  assetTypeOptionLabel,
  systemAssetTypeFieldLabel,
} from "@calibra-facil/shared/asset-type-catalog";
import { i18n } from "@lingui/core";
import type { MessageDescriptor } from "@lingui/core";
import { msg, t } from "@lingui/core/macro";
import {
  decimalSeparator,
  formatLocale,
  formatNumber,
} from "@calibra-facil/shared/format";
import { unitKind } from "@calibra-facil/shared/units";
import { capitalizesNouns } from "@calibra-facil/shared/text";
import { SPEC_CATALOG, type SpecField } from "./spec-catalog";

const DECIMAL_TEXT = /^-?\d+(\.\d+)?$/;

export type SpecDefinitionField = {
  key: string;
  label: string;
  type: string;
  unit?: string | null;
};

export function formatSpecificationValue(
  value: unknown,
  unit?: string,
  type?: string,
): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "—";
    if (type === "text") return String(value);
    const text = formatNumber(value, { maxDecimals: 10 });
    return unit ? `${text} ${unit}` : text;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") return "—";
    if (type === "number" && DECIMAL_TEXT.test(trimmed)) {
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

const KEEP_CAPITAL = new Set(["Inmetro"]);

export function toSentenceCase(label: string): string {
  if (capitalizesNouns(formatLocale())) return label.trim();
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
    const stored = specifications[key];
    return {
      key,
      label: specificationLabel(assetTypeSlug, key, field.label),
      value: formatSpecificationValue(
        typeof stored === "string"
          ? assetTypeOptionLabel(assetTypeSlug, key, stored.trim())
          : stored,
        field.unit,
        field.type,
      ),
    };
  });
}

function specificationLabel(
  assetTypeSlug: string | null | undefined,
  key: string,
  definedLabel: string | undefined,
): string {
  const source = systemAssetTypeFieldLabel(assetTypeSlug, key);
  if (source !== null) {
    const translated = assetTypeFieldLabel(assetTypeSlug, {
      key,
      label: source,
    });
    return translated === source ? toSentenceCase(source) : translated;
  }
  return definedLabel
    ? toSentenceCase(definedLabel)
    : formatSpecificationLabel(key);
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
  const label = defined?.label ?? (known ? i18n._(known) : undefined);
  if (fallback?.unitFrom) {
    return { label, type, unit: storedUnit(fallback, specifications) };
  }
  const fixed = defined?.unit ?? fallback?.unit ?? undefined;
  return { label, type, unit: inBaseUnit(fixed, baseMeasurementUnit) };
}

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
