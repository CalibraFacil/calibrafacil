import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

function namedTests(page: string): string[] {
  const text = readFileSync(
    new URL(`../content/docs/metodos/${page}`, import.meta.url),
    "utf8",
  );
  return [...text.matchAll(/`([\w-]+\/[\w./-]+\.(?:test|spec)\.ts)`/g)].flatMap(
    ([, file]) => (file === undefined ? [] : [file]),
  );
}

test("the assessor page names the same tests in each language, and each one exists", () => {
  const files = namedTests("validacao-do-calculo.mdx");
  assert.ok(files.length > 0);
  assert.deepEqual(namedTests("validacao-do-calculo.en.mdx"), files);
  for (const file of files) {
    assert.ok(
      existsSync(new URL(`../../../packages/${file}`, import.meta.url)),
      file,
    );
  }
});
