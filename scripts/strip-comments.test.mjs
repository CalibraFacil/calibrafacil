import assert from "node:assert/strict";
import { test } from "node:test";
import { excluded, stripFile } from "./strip-comments.mjs";

test("every .env.example keeps its comments", () => {
  for (const file of [
    "apps/api/.env.example",
    "apps/worker/.env.example",
    "deploy/.env.example",
    "packages/db/.env.example",
  ]) {
    assert.equal(excluded(file), true, file);
  }
});

test("other .env files are stripped", () => {
  assert.equal(excluded("apps/api/.env.local"), false);
  assert.equal(excluded("deploy/.env.production"), false);
  const { text, removed } = stripFile(
    "apps/api/.env.local",
    "# the port\nPORT=3000\n",
  );
  assert.equal(removed, 1);
  assert.equal(text, "PORT=3000\n");
});

test("the math engine, its validation dossiers, generated and golden files are left alone", () => {
  for (const file of [
    "packages/math-engine/src/index.ts",
    "packages/math-engine/scripts/statistics-reference.py",
    "validation/math-engine/v0.6.0/dossier.tex",
    "apps/web/src/routeTree.gen.ts",
    "packages/signing/src/trust-store.generated.ts",
    "packages/jobs-core/src/certificate/__golden__/pt-BR/amendment-current.html",
  ]) {
    assert.equal(excluded(file), true, file);
  }
  assert.equal(excluded("packages/shared/src/index.ts"), false);
});

test("a script comment is removed and its directive kept", () => {
  const { text, removed } = stripFile(
    "apps/api/src/x.ts",
    "// why\nconst list = [2, 1];\n// oxlint-disable-next-line unicorn/no-array-sort -- a copy\nlist.sort();\nexport { list };\n",
  );
  assert.equal(removed, 1);
  assert.equal(
    text,
    "const list = [2, 1];\n// oxlint-disable-next-line unicorn/no-array-sort\nlist.sort();\nexport { list };\n",
  );
});
