import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOTS = ["apps/api", "apps/worker"];
const ALWAYS = /^docker-compose\.yml$|^apps\/api\/|^apps\/worker\//;

function readWorkspace(repoRoot) {
  const byName = new Map();
  for (const group of ["apps", "packages"]) {
    const groupDir = path.join(repoRoot, group);
    if (!existsSync(groupDir)) continue;
    for (const entry of readdirSync(groupDir)) {
      const manifest = path.join(groupDir, entry, "package.json");
      if (!existsSync(manifest)) continue;
      const pkg = JSON.parse(readFileSync(manifest, "utf8"));
      const deps = Object.keys({
        ...pkg.dependencies,
        ...pkg.devDependencies,
        ...pkg.peerDependencies,
      });
      byName.set(pkg.name, { dir: `${group}/${entry}`, deps });
    }
  }
  return byName;
}

export function integrationDirs(workspace) {
  const dirByName = new Map(
    [...workspace].map(([name, info]) => [name, info.dir]),
  );
  const nameByDir = new Map(
    [...workspace].map(([name, info]) => [info.dir, name]),
  );
  const seen = new Set();
  const visit = (name) => {
    if (seen.has(name) || !workspace.has(name)) return;
    seen.add(name);
    for (const dep of workspace.get(name).deps) visit(dep);
  };
  for (const root of ROOTS) visit(nameByDir.get(root));
  return [...seen].map((name) => dirByName.get(name)).toSorted();
}

export function needsIntegration(changedFiles, dirs) {
  return changedFiles.some(
    (file) =>
      ALWAYS.test(file) || dirs.some((dir) => file.startsWith(`${dir}/`)),
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const repoRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "..",
  );
  const changed = readFileSync(process.argv[2] ?? 0, "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const dirs = integrationDirs(readWorkspace(repoRoot));
  process.stdout.write(needsIntegration(changed, dirs) ? "true" : "false");
}
