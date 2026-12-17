import {
  SYSTEM_ASSET_TYPES,
  isSystemAssetTypeSlug,
  type SystemAssetTypeSlug,
} from "@calibra-facil/shared/asset-type-catalog";
import {
  documentTextLanguage,
  type DocumentLanguage,
  type DocumentTextLanguage,
} from "@calibra-facil/shared/document-language";
import type { DisplaySpec } from "@calibra-facil/shared/format-specifications";

import { de } from "./de.js";
import { en } from "./en.js";
import { es } from "./es.js";
import { frCA } from "./fr-CA.js";
import { frFR } from "./fr-FR.js";
import { it } from "./it.js";
import { nl } from "./nl.js";
import { pl } from "./pl.js";
import { ptPT } from "./pt-PT.js";
import type { AssetTypeDocumentText } from "./types.js";

export type { AssetTypeDocumentText } from "./types.js";

type TranslatedLanguage = Exclude<DocumentTextLanguage, "pt-BR">;

export const ASSET_TYPE_DOCUMENT_TEXT: Readonly<
  Record<TranslatedLanguage, AssetTypeDocumentText>
> = {
  en,
  es,
  "fr-CA": frCA,
  "fr-FR": frFR,
  de,
  it,
  nl,
  pl,
  "pt-PT": ptPT,
};

type TypeText = {
  name: string;
  fields: Readonly<Record<string, string>>;
  options: Readonly<Record<string, Readonly<Record<string, string>>>>;
};

function sourceText(slug: SystemAssetTypeSlug): TypeText {
  const type = SYSTEM_ASSET_TYPES[slug];
  const fields: Readonly<Record<string, string>> = type.fields;
  const options: Readonly<Record<string, readonly string[]>> =
    "options" in type ? type.options : {};
  return {
    name: type.name,
    fields,
    options: Object.fromEntries(
      Object.entries(options).map(([key, values]) => [
        key,
        Object.fromEntries(values.map((value) => [value, value])),
      ]),
    ),
  };
}

function typeText(
  language: DocumentLanguage,
  slug: string | null | undefined,
): TypeText | null {
  if (!isSystemAssetTypeSlug(slug)) return null;
  const textLanguage = documentTextLanguage(language);
  if (textLanguage === "pt-BR") return sourceText(slug);
  const entry = ASSET_TYPE_DOCUMENT_TEXT[textLanguage][slug];
  const fields: Readonly<Record<string, string>> = entry.fields;
  return { name: entry.name, fields, options: entry.options ?? {} };
}

export function documentAssetTypeName(
  language: DocumentLanguage,
  slug: string | null | undefined,
  storedName: string | null | undefined,
): string | null {
  return typeText(language, slug)?.name ?? storedName ?? null;
}

export function documentAssetSpecs(
  language: DocumentLanguage,
  slug: string | null | undefined,
  specs: readonly DisplaySpec[],
): DisplaySpec[] {
  const text = typeText(language, slug);
  if (!text) return [...specs];
  return specs.map((spec) => {
    if (spec.key === undefined) return spec;
    return {
      ...spec,
      label: text.fields[spec.key] ?? spec.label,
      value: text.options[spec.key]?.[spec.value] ?? spec.value,
    };
  });
}
