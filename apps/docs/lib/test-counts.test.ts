import assert from "node:assert/strict";
import { test } from "node:test";

import { parseTestCounts, testsInFile, testsInSuite } from "./test-counts.ts";

test("reads the counts the build lists and refuses a file or suite it did not list", () => {
  const counts = parseTestCounts(
    JSON.stringify({
      suites: { "method-templates": 816 },
      files: { "method-templates/src/mass-balance-guide.test.ts": 8 },
    }),
  );
  assert.equal(testsInSuite(counts, "method-templates"), 816);
  assert.equal(
    testsInFile(counts, "method-templates/src/mass-balance-guide.test.ts"),
    8,
  );
  assert.throws(() => testsInFile(counts, "missing.test.ts"));
  assert.throws(() => testsInSuite(counts, "missing"));
  assert.throws(() => parseTestCounts(JSON.stringify({ suites: {} })));
});
