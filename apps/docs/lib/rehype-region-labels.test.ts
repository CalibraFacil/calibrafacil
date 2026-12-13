import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { rehypeRegionLabels } from "./rehype-region-labels.ts";

type Node = {
  type: string;
  value?: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: Node[];
};

/** A page with a heading, a table under it and a code block. */
function page(): Node {
  return {
    type: "root",
    children: [
      {
        type: "element",
        tagName: "h2",
        children: [{ type: "text", value: "Matrix" }],
      },
      { type: "element", tagName: "table", children: [] },
      { type: "element", tagName: "pre", children: [] },
    ],
  };
}

function labels(tree: Node): unknown[] {
  return (tree.children ?? [])
    .map((node) => node.properties?.dataRegionLabel)
    .filter((label) => label !== undefined);
}

describe("region labels follow the language of the file", () => {
  test("a pt-BR page names them in Portuguese", () => {
    const tree = page();
    rehypeRegionLabels()(tree, { path: "content/docs/metodos/formulas.mdx" });
    assert.deepEqual(labels(tree), ["Tabela: Matrix", "Código 1"]);
  });

  test("an English page (.en.mdx) names them in English", () => {
    const tree = page();
    rehypeRegionLabels()(tree, {
      path: "content/docs/metodos/formulas.en.mdx",
    });
    assert.deepEqual(labels(tree), ["Table: Matrix", "Code 1"]);
  });
});
