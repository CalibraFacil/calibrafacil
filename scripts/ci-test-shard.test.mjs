import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { TEST_SHARDS, parseArgs, shardPackages } from "./ci-test-shard.mjs";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

function workspaceTestPackages() {
  const names = [];
  for (const group of ["apps", "packages"]) {
    for (const entry of readdirSync(path.join(repoRoot, group))) {
      const manifest = path.join(repoRoot, group, entry, "package.json");
      if (!existsSync(manifest)) continue;
      const pkg = JSON.parse(readFileSync(manifest, "utf8"));
      if (pkg.scripts?.test) names.push(pkg.name);
    }
  }
  return names.toSorted();
}

test("every package with tests lands in exactly one shard", () => {
  const packages = workspaceTestPackages();
  const owners = new Map(packages.map((name) => [name, []]));
  for (const shard of Object.keys(TEST_SHARDS)) {
    for (const name of shardPackages(shard, packages))
      owners.get(name).push(shard);
  }
  for (const [name, shards] of owners) {
    assert.equal(
      shards.length,
      1,
      `${name} runs in ${shards.join(", ") || "no shard"}`,
    );
  }
});

test("every listed package exists and has tests", () => {
  const packages = new Set(workspaceTestPackages());
  for (const [shard, names] of Object.entries(TEST_SHARDS)) {
    for (const name of names ?? []) {
      assert.ok(
        packages.has(name),
        `${shard} lists ${name}, which has no tests`,
      );
    }
  }
});

test("a new package falls to the shard without a list", () => {
  const packages = [
    "@calibra-facil/web",
    "@calibra-facil/api",
    "@calibra-facil/new",
  ];
  assert.deepEqual(shardPackages("frontend", packages), ["@calibra-facil/web"]);
  assert.deepEqual(shardPackages("server", packages), ["@calibra-facil/api"]);
  assert.deepEqual(shardPackages("rest", packages), ["@calibra-facil/new"]);
});

test("a shard keeps only the packages the change selected", () => {
  assert.deepEqual(shardPackages("frontend", ["@calibra-facil/api"]), []);
  assert.deepEqual(shardPackages("rest", []), []);
});

test("an unknown shard is refused", () => {
  assert.throws(
    () => shardPackages("everything", []),
    /No test shard "everything"/,
  );
});

test("the arguments carry the shard and the change's filter", () => {
  assert.deepEqual(parseArgs([]), { shard: null, filters: [] });
  assert.deepEqual(
    parseArgs(["--shard=server", "--filter=...[origin/main...HEAD]"]),
    {
      shard: "server",
      filters: ["--filter=...[origin/main...HEAD]"],
    },
  );
  assert.throws(() => parseArgs(["server"]), /Unknown argument server/);
});
