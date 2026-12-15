import { describe, expect, it } from "vitest";
import { findClauseCitation } from "@calibra-facil/shared/clause-citations";
import {
  DOCUMENT_LANGUAGES,
  documentTextLanguage,
} from "@calibra-facil/shared/document-language";

import { SERVICE_ORDER_DOCUMENT_MESSAGES } from "./index.js";
import type { ServiceOrderDocumentMessages } from "./types.js";

function texts(value: unknown, path = ""): Array<[string, string]> {
  if (typeof value === "string") return [[path, value]];
  if (typeof value === "function") {
    if (path.endsWith("formatQuantity")) return [];
    const result: unknown = value("{n}", 1);
    return texts(result, `${path}()`);
  }
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => texts(item, `${path}[${index}]`));
  }
  if (typeof value === "object" && value !== null) {
    return Object.entries(value).flatMap(([key, item]) =>
      texts(item, path ? `${path}.${key}` : key),
    );
  }
  return [];
}

const SOURCE = SERVICE_ORDER_DOCUMENT_MESSAGES["pt-BR"];
const TRANSLATIONS = Object.entries(SERVICE_ORDER_DOCUMENT_MESSAGES).filter(
  ([language]) => language !== "pt-BR",
);

function pathsOf(messages: ServiceOrderDocumentMessages) {
  return texts(messages).map(([path]) => path);
}

describe("service-order document messages", () => {
  it("has a table for every document language", () => {
    for (const language of DOCUMENT_LANGUAGES) {
      expect(
        SERVICE_ORDER_DOCUMENT_MESSAGES[documentTextLanguage(language)],
      ).toBeDefined();
    }
  });

  it.each(TRANSLATIONS)(
    "%s has every text of the pt-BR source, none empty",
    (_, messages) => {
      expect(pathsOf(messages)).toEqual(pathsOf(SOURCE));
      for (const [path, text] of texts(messages)) {
        if (path.startsWith("receipt.versionPrefix")) continue;
        if (path.endsWith("()[1]")) continue;
        expect(text.trim(), path).not.toBe("");
      }
    },
  );

  it.each(TRANSLATIONS)(
    "%s keeps the value of every sentence with a placeholder",
    (_, messages) => {
      const withValue = texts(messages).filter(([, text]) =>
        text.includes("{n}"),
      );
      expect(withValue.map(([path]) => path)).toEqual(
        texts(SOURCE)
          .filter(([, text]) => text.includes("{n}"))
          .map(([path]) => path),
      );
    },
  );

  it.each(TRANSLATIONS)("%s is not a copy of pt-BR", (language, messages) => {
    const source = new Map(texts(SOURCE));
    const copied = texts(messages).filter(
      ([path, text]) => source.get(path) === text,
    );
    const limit = language === "pt-PT" ? 0.75 : language === "es" ? 0.3 : 0.15;
    expect(copied.length / texts(messages).length).toBeLessThan(limit);
    expect(messages.intake.instructionApproval).not.toBe(
      SOURCE.intake.instructionApproval,
    );
  });

  it("cites no clause, article or edition of a standard in any language", () => {
    for (const [language, messages] of Object.entries(
      SERVICE_ORDER_DOCUMENT_MESSAGES,
    )) {
      for (const [path, text] of texts(messages)) {
        expect(findClauseCitation(text), `${language} ${path}`).toBeNull();
      }
    }
  });

  it("names no Brazilian ordinance or body outside pt-BR", () => {
    for (const [language, messages] of TRANSLATIONS) {
      for (const [path, text] of texts(messages)) {
        expect(text, `${language} ${path}`).not.toMatch(
          /Inmetro|IPEM|RBMLQ|Portaria|CNPJ|CPF/,
        );
      }
    }
  });

  it("writes European Portuguese, not Brazilian", () => {
    const brazilian =
      /\b(usuário|arquivo|tela|salvar|cadastro|registro|registrad|equipe|celular|contato|senha|você|patrimônio|recepção|comprovante|frete)\b/iu;
    for (const [path, text] of texts(
      SERVICE_ORDER_DOCUMENT_MESSAGES["pt-PT"],
    )) {
      expect(text, path).not.toMatch(brazilian);
    }
  });

  it("puts a no-break space before a French colon", () => {
    for (const language of ["fr-CA", "fr-FR"] as const) {
      for (const [path, text] of texts(
        SERVICE_ORDER_DOCUMENT_MESSAGES[language],
      )) {
        expect(text, `${language} ${path}`).not.toMatch(/[^ ]:/);
      }
    }
  });
});
