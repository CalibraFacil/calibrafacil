import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { findAppToAppDependencies, readApps } from "./check-app-boundaries.mjs";

const app = (dir, name, extra = {}) => ({
  dir,
  manifest: { name, ...extra },
});

assert.deepEqual(
  findAppToAppDependencies([
    app("apps/api", "@calibra-facil/api", {
      dependencies: { "@calibra-facil/jobs-core": "workspace:^" },
    }),
    app("apps/worker", "@calibra-facil/worker"),
  ]),
  [],
);

for (const field of [
  "dependencies",
  "devDependencies",
  "peerDependencies",
  "optionalDependencies",
]) {
  const violations = findAppToAppDependencies([
    app("apps/api", "@calibra-facil/api", {
      [field]: { "@calibra-facil/worker": "workspace:^" },
    }),
    app("apps/worker", "@calibra-facil/worker"),
  ]);
  assert.equal(violations.length, 1, field);
  assert.match(violations[0], /apps\/api depends on @calibra-facil\/worker/);
  assert.match(violations[0], new RegExp(field));
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
assert.deepEqual(findAppToAppDependencies(readApps(root)), []);

console.log("check-app-boundaries tests passed.");
