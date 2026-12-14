import { describe, expect, it, vi } from "vitest";
import {
  isAllowedScriptComment,
  isCommentExemptPath,
  scriptCommentDirectives,
} from "../src/lib/comment-directives.ts";
import { expectClean, expectViolation } from "./harness.ts";

const RULE = "no-comments";

vi.setConfig({ testTimeout: 30_000 });

describe("calibra/no-comments (real oxlint)", () => {
  it("reports a line comment", async () => {
    await expectViolation(RULE, {
      "apps/api/src/a.ts": "// explains the next line\nexport const a = 1;\n",
    });
  });

  it("reports a trailing line comment", async () => {
    await expectViolation(RULE, {
      "apps/web/src/b.ts": "export const b = 1; // why\n",
    });
  });

  it("reports a JSDoc block", async () => {
    await expectViolation(RULE, {
      "packages/shared/src/c.ts":
        "/**\n * Adds two numbers.\n */\nexport const add = (x: number, y: number) => x + y;\n",
    });
  });

  it("reports a JSX comment", async () => {
    await expectViolation(RULE, {
      "apps/web/src/d.tsx":
        "export const D = () => (\n  <div>\n    {/* the header */}\n    <h1>x</h1>\n  </div>\n);\n",
    });
  });

  it("reports commented-out code and a TODO", async () => {
    await expectViolation(RULE, {
      "apps/worker/src/e.ts":
        "// TODO: remove\n// const old = 1;\nexport {};\n",
    });
  });

  it("reports a directive that carries a reason", async () => {
    await expectViolation(RULE, {
      "apps/api/src/f.ts":
        "const list = [3, 1];\n// oxlint-disable-next-line unicorn/no-array-sort -- a fresh array\nlist.sort();\nexport { list };\n",
    });
    await expectViolation(RULE, {
      "apps/api/src/g.ts":
        "// @ts-expect-error the value is wrong on purpose\nexport const g: number = 'x';\n",
    });
  });

  it("reports a docblock that mixes a pragma with prose", async () => {
    await expectViolation(RULE, {
      "apps/web/src/h.test.tsx":
        "/**\n * @vitest-environment jsdom\n * Renders the page.\n */\nexport {};\n",
    });
  });

  it("allows the toolchain directives", async () => {
    await expectClean(RULE, {
      "apps/api/src/ok.ts": [
        "#!/usr/bin/env node",
        '/// <reference types="vite/client" />',
        "// @vitest-environment jsdom",
        "// oxlint-disable-next-line no-await-in-loop",
        "for (const x of [1]) await Promise.resolve(x);",
        "// eslint-disable-next-line no-console",
        "console.log(1);",
        "/* oxlint-disable calibra/no-unlocalized-strings */",
        "/* oxlint-enable calibra/no-unlocalized-strings */",
        "// @ts-expect-error",
        "export const n: number = 'x';",
        "// @ts-nocheck",
        "export const pure = /* @__PURE__ */ Object.freeze({});",
        "export const pure2 = /*#__PURE__*/ Object.freeze({});",
        "export const lazy = () => import(/* @vite-ignore */ './x.js');",
        "// prettier-ignore",
        "export const grid = [1,0,0,1];",
        "",
      ].join("\n"),
      "packages/email/emails/x.tsx":
        "/** @jsxRuntime automatic */\n/** @jsxImportSource react */\nexport const X = () => <p>x</p>;\n",
      "apps/web/src/y.tsx":
        "export const Y = () => (\n  <div>\n    {/* oxlint-disable-next-line calibra/no-unlocalized-strings */}\n    <p>x</p>\n  </div>\n);\n",
    });
  });

  it("leaves the pinned math engine and generated files alone", async () => {
    await expectClean(RULE, {
      "packages/math-engine/src/propagation.ts":
        "// GUM 5.1.2\nexport const k = 2;\n",
      "packages/signing/src/trust-store.generated.ts":
        "// written by scripts/build-trust-store.mjs\nexport const pem = '';\n",
      "apps/web/src/routeTree.gen.ts": "/* generated */\nexport {};\n",
    });
  });

  it("does not see comment markers inside strings, templates, regexes and JSX text", async () => {
    await expectClean(RULE, {
      "apps/web/src/z.tsx": [
        'export const url = "https://example.com/a";',
        "export const sql = `select 1 -- not a comment /* nor this */`;",
        "export const re = /\\/\\/ not a comment/;",
        "export const Z = () => <p>// not a comment /* nor this */</p>;",
        "",
      ].join("\n"),
    });
  });
});

describe("comment exemptions", () => {
  it("exempts every .env.example and nothing else of the .env family", () => {
    for (const file of [
      "apps/api/.env.example",
      "apps/worker/.env.example",
      "deploy/.env.example",
      "packages/db/.env.example",
      "/home/dev/calibrafacil/deploy/.env.example",
    ]) {
      expect(isCommentExemptPath(file), file).toBe(true);
    }
    expect(isCommentExemptPath("apps/api/.env.local")).toBe(false);
    expect(isCommentExemptPath("apps/api/.env.example.bak")).toBe(false);
  });

  it("exempts the math engine and its validation dossiers, not other validation folders", () => {
    expect(isCommentExemptPath("packages/math-engine/src/index.ts")).toBe(true);
    expect(
      isCommentExemptPath("validation/math-engine/v0.6.0/dossier.tex"),
    ).toBe(true);
    expect(
      isCommentExemptPath("apps/web/src/features/methods/validation/x.ts"),
    ).toBe(false);
  });

  it("exempts golden files, whose bytes pin a rendered output", () => {
    expect(
      isCommentExemptPath(
        "packages/jobs-core/src/certificate/__golden__/pt-BR/amendment-current.html",
      ),
    ).toBe(true);
    expect(
      isCommentExemptPath("packages/jobs-core/src/certificate/golden.ts"),
    ).toBe(false);
  });
});

describe("comment directive allowlist", () => {
  it("drops the reason of a lint directive and keeps its rules", () => {
    expect(
      scriptCommentDirectives(
        "Line",
        " oxlint-disable-next-line eslint/no-await-in-loop, unicorn/x -- one at a time",
      ),
    ).toEqual(["oxlint-disable-next-line eslint/no-await-in-loop, unicorn/x"]);
    expect(
      scriptCommentDirectives(
        "Block",
        " oxlint-disable no-await-in-loop -- one shot at a time, the dev stack and its\n   pages */",
      ),
    ).toEqual(["oxlint-disable no-await-in-loop"]);
  });

  it("drops the text after a TypeScript directive", () => {
    expect(
      scriptCommentDirectives("Line", " @ts-expect-error — wrong on purpose"),
    ).toEqual(["@ts-expect-error"]);
  });

  it("keeps only the pragmas of a docblock", () => {
    expect(
      scriptCommentDirectives(
        "Block",
        "*\n * @vitest-environment jsdom\n *\n * Renders the page.\n ",
      ),
    ).toEqual(["@vitest-environment jsdom"]);
  });

  it("treats prose that mentions a directive as a comment", () => {
    expect(
      scriptCommentDirectives(
        "Line",
        " that must stay as written takes an oxlint-disable comment",
      ),
    ).toEqual([]);
    expect(isAllowedScriptComment("Line", " #region helpers")).toBe(false);
  });

  it("accepts only the canonical form", () => {
    expect(isAllowedScriptComment("Line", " @vitest-environment jsdom")).toBe(
      true,
    );
    expect(isAllowedScriptComment("Line", "  @ts-check")).toBe(false);
    expect(isAllowedScriptComment("Block", "* @jsxImportSource react ")).toBe(
      true,
    );
    expect(isAllowedScriptComment("Block", "#__PURE__")).toBe(true);
    expect(
      isAllowedScriptComment("Line", '/ <reference types="vite/client" />'),
    ).toBe(true);
  });
});
