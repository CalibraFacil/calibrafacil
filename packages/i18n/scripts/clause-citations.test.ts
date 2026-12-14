import { describe, expect, it } from "vitest";
import {
  SOURCE_CATALOGS,
  catalogCitations,
  emailTemplateCitations,
  isRegistryMessage,
} from "./clause-citations";

describe("the reference registry allowlist", () => {
  it("exempts a message whose only source is the registry", () => {
    expect(
      isRegistryMessage({
        id: "Trabalho não conforme (7.10)",
        files: ["packages/shared/src/standard-references.ts"],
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
      }),
    ).toBe(false);
    expect(
      isRegistryMessage({ id: "Trabalho não conforme (7.10)", files: [] }),
    ).toBe(false);
  });
});

describe("UI text cites no clause numbers or editions of a standard", () => {
  it.each(SOURCE_CATALOGS)("%s", (catalog) => {
    expect(catalogCitations(catalog)).toEqual([]);
  });

  it("packages/email templates", () => {
    expect(emailTemplateCitations()).toEqual([]);
  });
});
