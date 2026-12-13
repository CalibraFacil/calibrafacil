import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { langPrefix, localizedPath } from "./i18n.ts";

describe("the language switch", () => {
  test("pt-BR to English adds the prefix", () => {
    assert.equal(
      localizedPath("/metodos/formulas", "en"),
      "/en/metodos/formulas",
    );
    assert.equal(localizedPath("/", "en"), "/en");
  });

  test("English to pt-BR drops it", () => {
    assert.equal(
      localizedPath("/en/metodos/formulas", "pt-BR"),
      "/metodos/formulas",
    );
    assert.equal(localizedPath("/en", "pt-BR"), "/");
  });

  test("the current language stays where it is", () => {
    assert.equal(localizedPath("/en/incerteza", "en"), "/en/incerteza");
    assert.equal(localizedPath("/incerteza", "pt-BR"), "/incerteza");
  });

  test("a stray /pt-BR prefix is not kept", () => {
    assert.equal(localizedPath("/pt-BR/incerteza", "pt-BR"), "/incerteza");
  });
});

describe("the prefix of a language", () => {
  test("is empty for the default language", () => {
    assert.equal(langPrefix("pt-BR"), "");
    assert.equal(langPrefix("en"), "/en");
  });
});
