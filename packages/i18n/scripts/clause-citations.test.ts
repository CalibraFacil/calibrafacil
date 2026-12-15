import { describe, expect, it } from "vitest";
import {
  SOURCE_CATALOGS,
  TRANSLATED_CATALOGS,
  catalogCitations,
  translatedCatalogCitations,
  emailTemplateCitations,
  isRegistryMessage,
} from "./clause-citations";

describe("the reference registry allowlist", () => {
  it("exempts a message whose only source is the registry", () => {
    expect(
      isRegistryMessage({
        id: "Trabalho não conforme (7.10)",
        files: ["packages/shared/src/standard-references.ts"],
        translation: "",
      }),
    ).toBe(true);
  });

  it("still checks a message the registry shares with another file", () => {
    expect(
      isRegistryMessage({
        id: "Trabalho não conforme (7.10)",
        files: [
          "packages/shared/src/standard-references.ts",
          "apps/web/src/features/quality/nc-list-page.tsx",
        ],
        translation: "",
      }),
    ).toBe(false);
    expect(
      isRegistryMessage({
        id: "Trabalho não conforme (7.10)",
        files: [],
        translation: "",
      }),
    ).toBe(false);
  });
});

describe("UI text cites no clause numbers or editions of a standard", () => {
  it.each(SOURCE_CATALOGS)("%s", (catalog) => {
    expect(catalogCitations(catalog)).toEqual([]);
  });

  it.each(TRANSLATED_CATALOGS)("%s (translations)", (catalog) => {
    expect(translatedCatalogCitations(catalog)).toEqual([]);
  });

  it("packages/email templates", () => {
    expect(emailTemplateCitations()).toEqual([]);
  });
});
