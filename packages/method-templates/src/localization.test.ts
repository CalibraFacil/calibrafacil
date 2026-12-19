import { describe, expect, it } from "vitest";
import {
  compileMethodDraft,
  type MethodDraft,
  type MethodPreviewScenario,
} from "@calibra-facil/method-definition";
import { loadMathEngine } from "@calibra-facil/math-engine";
import { LOCALES } from "@calibra-facil/i18n/locales";
import { VERIFY_MARKER_TOKEN } from "@calibra-facil/shared/verify-marker";
import { METHOD_TEMPLATE_LANGUAGES } from "@calibra-facil/schemas";

import {
  localizeTemplateSource,
  templateStructure,
  templateText,
  translationFor,
} from "./localization";
import { TEMPLATE_REGISTRY, listTemplates } from "./registry";
import * as massBalance from "./templates/mass-balance";
import type { TemplateLocalization, TranslatedLanguage } from "./types";

const engine = await loadMathEngine();

const TRANSLATED_LANGUAGES = METHOD_TEMPLATE_LANGUAGES.filter(
  (language): language is TranslatedLanguage => language !== "pt-BR",
);

const LOCALIZATIONS: ReadonlyArray<readonly [string, TemplateLocalization]> = [
  ...Object.values(TEMPLATE_REGISTRY).map(
    (template) => [template.key, template.localization] as const,
  ),
  ["mass-balance", massBalance.localization],
];

const PORTUGUESE_WORDS =
  /(?:^|[^\p{L}])(incertezas?|padrão|padrões|leituras?|medição|medições|calibração|calibrações|não|rascunho|repetibilidade|empuxo|excentricidade|resolução|indicação|indicações|abrangência|fator|revisão|vidraria|umidade|orvalho|balanças?|pesagem|desvio|graus|liberdade|efetivos?|referência|contribuição|contribuições|também|então|através|após|pela|uma|seu|são|estão|saída|ensaio|ensaios|aquecimento|termohigrômetro|tacômetro|dinamômetro)(?![\p{L}])/iu;
const PORTUGUESE_LETTERS = /[ãõ]|ção|ções/iu;
const BRAZILIAN_WORDS =
  /(?:^|[^\p{L}])(umidade|empuxo|tacômetro|termohigrômetro|higrômetro|dinamômetro|registros?|arquivos?|usuári[oa]s?|telas?|você|planilhas?|equipes?|contatos?|econômic\p{L}*|eletrônic\p{L}*|abrangência)(?![\p{L}])/iu;
const MARKER = VERIFY_MARKER_TOKEN;

const IDENTIFIER = /[\p{L}\p{N}]*_[\p{L}\p{N}_]*/gu;

function prose(text: string): string {
  return text.split(MARKER).join("").replace(IDENTIFIER, " ");
}

function digitsOf(text: string): string {
  return [...text.replace(/[^0-9]/g, "")].sort().join("");
}

function markersOf(text: string): number {
  return text.split(MARKER).length - 1;
}

describe("template text languages follow the UI languages", () => {
  it("offers exactly the UI locales", () => {
    expect([...METHOD_TEMPLATE_LANGUAGES]).toEqual([...LOCALES]);
  });
});

describe.each(LOCALIZATIONS)("%s text", (_key, localization) => {
  const source = templateText(localization.source);
  const paths = Object.keys(source).sort();

  describe.each(TRANSLATED_LANGUAGES)("%s", (language) => {
    const translation = localization.translations[language];

    it("has every text of the pt-BR source and nothing else", () => {
      expect(Object.keys(translation).sort()).toEqual(paths);
    });

    it("has no empty text", () => {
      const empty = Object.entries(translation)
        .filter(([, text]) => text.trim().length === 0)
        .map(([path]) => path);
      expect(empty).toEqual([]);
    });

    it("keeps every number and every verification marker of the source", () => {
      const drift = paths.flatMap((path) => {
        const original = source[path] ?? "";
        const translated = translation[path] ?? "";
        const problems: string[] = [];
        if (digitsOf(original) !== digitsOf(translated)) {
          problems.push(`${path}: digits ${original} → ${translated}`);
        }
        if (markersOf(original) !== markersOf(translated)) {
          problems.push(`${path}: ${MARKER} count differs`);
        }
        return problems;
      });
      expect(drift).toEqual([]);
    });

    it("changes only text, never keys, formulas, units or numbers", () => {
      const localized = localizeTemplateSource(
        localization.source,
        translationFor(localization.translations, language),
      );
      expect(templateStructure(localized)).toEqual(
        templateStructure(localization.source),
      );
      expect(templateText(localized)).toEqual(translation);
    });

    if (language === "pt-PT") {
      it("uses Portugal's words, not Brazil's", () => {
        const brazilian = Object.entries(translation).flatMap(
          ([path, text]) => {
            const match = BRAZILIAN_WORDS.exec(prose(text));
            return match ? [`${path}: “${match[1]}” in ${text}`] : [];
          },
        );
        expect(brazilian).toEqual([]);
      });
    } else {
      it("has no Portuguese left", () => {
        const portuguese = Object.entries(translation).flatMap(
          ([path, text]) => {
            const words = prose(text);
            const match =
              PORTUGUESE_WORDS.exec(words) ?? PORTUGUESE_LETTERS.exec(words);
            return match ? [`${path}: “${match[0].trim()}” in ${text}`] : [];
          },
        );
        expect(portuguese).toEqual([]);
      });
    }
  });
});

function numbersOf(value: unknown): unknown[] {
  if (typeof value === "number") return [value];
  if (typeof value === "string") {
    return value.trim() !== "" && Number.isFinite(Number(value)) ? [value] : [];
  }
  if (Array.isArray(value)) return value.flatMap(numbersOf);
  if (value !== null && typeof value === "object") {
    return Object.entries(value)
      .sort(([left], [right]) => left.localeCompare(right))
      .flatMap(([, item]) => numbersOf(item));
  }
  return [];
}

function compiledResults(
  draft: MethodDraft,
  previewScenarios: readonly MethodPreviewScenario[],
) {
  const result = compileMethodDraft(draft, {
    engine,
    previewScenarios: [...previewScenarios],
    requirePublishable: previewScenarios.length > 0,
    includePreviewScenariosInFingerprint: false,
  });
  if (!result.ok) {
    throw new Error(
      result.diagnostics.map((d) => `${d.code}: ${d.message}`).join("\n"),
    );
  }
  return result;
}

function withoutText(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutText);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(
          ([key]) =>
            !["label", "name", "description", "phaseBlockLabel"].includes(key),
        )
        .map(([key, item]) => [key, withoutText(item)]),
    );
  }
  return value;
}

function withoutFingerprints(models: ReadonlyArray<object>): unknown[] {
  return models.map((model) =>
    Object.fromEntries(
      Object.entries(model).filter(([key]) => key !== "modelFingerprint"),
    ),
  );
}

describe.each(listTemplates().map((template) => [template.key, template]))(
  "%s compiled in every language",
  (_key, ptBr) => {
    const reference = compiledResults(ptBr.buildDraft(), ptBr.previewScenarios);

    it.each(TRANSLATED_LANGUAGES)("%s", (language) => {
      const template = ptBr.inLanguage(language);
      expect(template.language).toBe(language);
      expect(template.templateVersion).toBe(ptBr.templateVersion);
      const localized = compiledResults(
        template.buildDraft(),
        template.previewScenarios,
      );
      expect(withoutText(localized.method.inputs)).toEqual(
        withoutText(reference.method.inputs),
      );
      expect(withoutText(localized.method.formulas)).toEqual(
        withoutText(reference.method.formulas),
      );
      expect(
        withoutText(withoutFingerprints(localized.method.measurementModels)),
      ).toEqual(
        withoutText(withoutFingerprints(reference.method.measurementModels)),
      );
      expect(localized.previewResults.map((preview) => preview.passed)).toEqual(
        reference.previewResults.map((preview) => preview.passed),
      );
      expect(numbersOf(localized.previewResults)).toEqual(
        numbersOf(reference.previewResults),
      );
      expect(template.governance?.workedExample?.expected).toEqual(
        ptBr.governance?.workedExample?.expected,
      );
    });
  },
);

describe("mass-balance example method in every language", () => {
  const reference = compiledResults(massBalance.buildDraft(), []);

  it.each(TRANSLATED_LANGUAGES)("%s", (language) => {
    const localized = compiledResults(massBalance.buildDraft({ language }), []);
    expect(withoutText(localized.method.formulas)).toEqual(
      withoutText(reference.method.formulas),
    );
    expect(withoutText(localized.method.inputs)).toEqual(
      withoutText(reference.method.inputs),
    );
  });
});

describe("the verification marker", () => {
  it("reads in the method's language once a template is materialized", () => {
    const expected: Record<string, string> = {
      "pt-BR": "[VERIFICAR]",
      en: "[VERIFY]",
      de: "[PRÜFEN]",
      it: "[DA VERIFICARE]",
      "fr-FR": "[À VÉRIFIER]",
    };
    for (const [language, marker] of Object.entries(expected)) {
      const template = listTemplates(
        METHOD_TEMPLATE_LANGUAGES.find((candidate) => candidate === language),
      ).find((candidate) => candidate.key === "weighing-instrument");
      const definition = JSON.stringify(template?.productDefinition);
      expect(definition).toContain(marker);
      expect(definition).not.toContain(VERIFY_MARKER_TOKEN);
      expect(
        template?.productDefinition.certificateContent?.procedureCode,
      ).toBe(marker);
    }
  });
});
