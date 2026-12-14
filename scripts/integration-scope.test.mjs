import assert from "node:assert/strict";
import test from "node:test";
import { integrationDirs, needsIntegration } from "./integration-scope.mjs";

const workspace = new Map([
  [
    "@calibra-facil/api",
    { dir: "apps/api", deps: ["@calibra-facil/db", "@calibra-facil/email"] },
  ],
  [
    "@calibra-facil/worker",
    { dir: "apps/worker", deps: ["@calibra-facil/db"] },
  ],
  [
    "@calibra-facil/db",
    { dir: "packages/db", deps: ["@calibra-facil/shared"] },
  ],
  ["@calibra-facil/email", { dir: "packages/email", deps: [] }],
  ["@calibra-facil/shared", { dir: "packages/shared", deps: [] }],
  [
    "@calibra-facil/ui",
    { dir: "packages/ui", deps: ["@calibra-facil/shared"] },
  ],
  ["@calibra-facil/web", { dir: "apps/web", deps: ["@calibra-facil/ui"] }],
]);

test("the api and worker reach their dependencies transitively", () => {
  assert.deepEqual(integrationDirs(workspace), [
    "apps/api",
    "apps/worker",
    "packages/db",
    "packages/email",
    "packages/shared",
  ]);
});

test("a change in a package the api uses runs the integration tests", () => {
  const dirs = integrationDirs(workspace);
  assert.equal(needsIntegration(["packages/shared/src/x.ts"], dirs), true);
  assert.equal(needsIntegration(["apps/worker/src/y.ts"], dirs), true);
  assert.equal(needsIntegration(["docker-compose.yml"], dirs), true);
});

test("a change only the frontends use skips them", () => {
  const dirs = integrationDirs(workspace);
  assert.equal(
    needsIntegration(
      [
        "packages/ui/src/button.tsx",
        "apps/web/src/a.tsx",
        "apps/site/index.html",
        "apps/docs/x.mdx",
      ],
      dirs,
    ),
    false,
  );
});

test("a package whose name shares a prefix is not confused with another", () => {
  const dirs = integrationDirs(workspace);
  assert.equal(needsIntegration(["packages/shared-extra/a.ts"], dirs), false);
});
