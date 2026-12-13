import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  destinationOf,
  normalizePathname,
  resultsStatus,
} from "./search-dialog-model.ts";

const page = { type: "page" };
const heading = { type: "heading" };
const text = { type: "text" };

describe("resultsStatus", () => {
  test("says nothing until something is typed", () => {
    assert.equal(resultsStatus("  ", false, false, null), "");
  });

  test("is searching while the answer is not there", () => {
    assert.equal(resultsStatus("cert", true, false, []), "Buscando…");
    assert.equal(resultsStatus("cert", false, false, null), "Buscando…");
  });

  test("says when the search failed and when nothing was found", () => {
    assert.equal(
      resultsStatus("cert", false, true, null),
      "Não foi possível carregar a busca",
    );
    assert.equal(
      resultsStatus("cert", false, false, []),
      "Nenhum resultado encontrado",
    );
  });

  test("counts the pages and the passages the list shows, not the rows", () => {
    assert.equal(resultsStatus("cert", false, false, [page]), "1 página");
    assert.equal(
      resultsStatus("cert", false, false, [page, page]),
      "2 páginas",
    );
    assert.equal(
      resultsStatus("cert", false, false, [page, heading]),
      "1 página, 1 trecho",
    );
    assert.equal(
      resultsStatus("cert", false, false, [
        page,
        heading,
        text,
        page,
        text,
        text,
        page,
      ]),
      "3 páginas, 4 trechos",
    );
  });
});

describe("resultsStatus in English", () => {
  test("says the same things in the reader's language", () => {
    assert.equal(resultsStatus("cert", true, false, [], "en"), "Searching…");
    assert.equal(
      resultsStatus("cert", false, false, [], "en"),
      "No results found",
    );
    assert.equal(
      resultsStatus("cert", false, false, [page, heading, page], "en"),
      "2 pages, 1 excerpt",
    );
  });
});

describe("resultsStatus, links that leave the docs", () => {
  const link = { type: "page", external: true };
  const linkExcerpt = { type: "text", external: true };

  test("a card to the repository is a link, not a page", () => {
    assert.equal(
      resultsStatus("docker", false, false, [link]),
      "1 link externo",
    );
    assert.equal(
      resultsStatus("docker", false, false, [link, link]),
      "2 links externos",
    );
  });

  test("pages, links and passages are counted apart", () => {
    assert.equal(
      resultsStatus("api", false, false, [page, link, heading, linkExcerpt]),
      "1 página, 1 link externo, 2 trechos",
    );
    assert.equal(
      resultsStatus("api", false, false, [page, page, link]),
      "2 páginas, 1 link externo",
    );
    assert.equal(
      resultsStatus("api", false, false, [link, text]),
      "1 link externo, 1 trecho",
    );
  });
});

describe("destinationOf", () => {
  test("a page is its pathname under the base path", () => {
    assert.deepEqual(destinationOf("/calibracao/ativos", "/docs"), {
      pathname: "/docs/calibracao/ativos",
      id: null,
    });
  });

  test("a heading adds its id, decoded", () => {
    assert.deepEqual(
      destinationOf("/incerteza/motor-matematico#incerteza-tipo-a", "/docs"),
      { pathname: "/docs/incerteza/motor-matematico", id: "incerteza-tipo-a" },
    );
    assert.deepEqual(
      destinationOf("/conceitos/glossario#calibra%C3%A7%C3%A3o", "/docs").id,
      "calibração",
    );
    // A malformed escape is kept as written.
    assert.equal(destinationOf("/p#%E0%A4%A", "/docs").id, "%E0%A4%A");
  });

  test("the landing page is the base path, with or without its slash", () => {
    const { pathname } = destinationOf("/", "/docs");
    assert.equal(pathname, "/docs");
    assert.equal(normalizePathname("/docs/"), pathname);
    assert.equal(normalizePathname("/docs"), pathname);
  });
});
