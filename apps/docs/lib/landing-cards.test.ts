import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import {
  isExternal,
  LANDING_SECTION,
  parseLandingCards,
} from "./landing-cards.ts";

const landing = readFileSync(
  new URL("../content/docs/index.mdx", import.meta.url),
  "utf8",
);
const landingEn = readFileSync(
  new URL("../content/docs/index.en.mdx", import.meta.url),
  "utf8",
);

describe("the landing page's path chooser", () => {
  const cards = parseLandingCards(landing);

  test("lists the cards of the first grid, with title, link and text", () => {
    assert.deepEqual(
      cards.map((card) => card.title),
      [
        "Usar no laboratório",
        "Hospedar o seu próprio",
        "Integrar por API",
        "Entender a arquitetura",
      ],
    );
    for (const card of cards) {
      assert.ok(card.href.length > 0 && card.text.length > 0, card.title);
      assert.ok(!card.text.includes("\n"), card.title);
    }
  });

  test("stops at the next section (the second grid is not a way in)", () => {
    assert.ok(landing.includes(`## ${LANDING_SECTION["pt-BR"]}`));
    assert.ok(!cards.some((card) => card.title === "Ordens de serviço"));
  });

  test("every card leads to a page of the docs, the hosting and code sections among them", () => {
    assert.ok(cards.every((card) => !isExternal(card.href)));
    assert.deepEqual(
      cards.map((card) => card.href),
      [
        "/primeiros-passos/visao-geral",
        "/auto-hospedagem/inicio-rapido",
        "/integracoes/api/autenticacao",
        "/desenvolvimento/arquitetura",
      ],
    );
  });

  test("a card's keywords are read, and only the hosting card has them", () => {
    const withKeywords = cards.filter((card) => card.keywords !== null);
    assert.deepEqual(
      withKeywords.map((card) => card.title),
      ["Hospedar o seu próprio"],
    );
    const keywords = (withKeywords[0]?.keywords ?? "").toLowerCase();
    for (const word of [
      "docker compose",
      "backup postgres",
      "backup do banco",
      "self-hosted",
      "self hosted",
      "hospedagem própria",
      "rodar em servidor",
      "postgres",
    ]) {
      assert.ok(keywords.includes(word), word);
    }
  });

  test("a card without keywords has none", () => {
    assert.deepEqual(
      parseLandingCards(
        `## ${LANDING_SECTION["pt-BR"]}\n<Card title="A" href="/a">Texto</Card>\n<Card title="B" href="/b" keywords="x, y">Texto</Card>`,
      ),
      [
        { title: "A", href: "/a", text: "Texto", keywords: null },
        { title: "B", href: "/b", text: "Texto", keywords: "x, y" },
      ],
    );
  });

  test("a document without the section has no cards", () => {
    assert.deepEqual(parseLandingCards("# Nada\n"), []);
  });
});

describe("the English landing page's path chooser", () => {
  const cards = parseLandingCards(landingEn, "en");

  test("has the same four ways in, each to the English page", () => {
    assert.deepEqual(
      cards.map((card) => card.href),
      [
        "/en/primeiros-passos/visao-geral",
        "/en/auto-hospedagem/inicio-rapido",
        "/en/integracoes/api/autenticacao",
        "/en/desenvolvimento/arquitetura",
      ],
    );
  });

  test("the hosting card is found by the English words for it", () => {
    const hosting = cards.find((card) => card.keywords !== null);
    assert.equal(hosting?.title, "Host your own");
    for (const word of ["docker compose", "database backup", "self-hosting"]) {
      assert.ok(hosting?.keywords?.includes(word), word);
    }
  });

  test("the pt-BR heading is not read on the English page", () => {
    assert.deepEqual(parseLandingCards(landingEn, "pt-BR"), []);
  });
});
