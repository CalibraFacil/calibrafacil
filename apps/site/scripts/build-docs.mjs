import { execFileSync } from "node:child_process";
import { cpSync, existsSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));
const docsDir = fileURLToPath(new URL("../../docs/", import.meta.url));
const exported = fileURLToPath(new URL("../../docs/out/", import.meta.url));
const target = fileURLToPath(new URL("../dist/docs/", import.meta.url));
const nextBin = fileURLToPath(
  new URL("../../docs/node_modules/next/dist/bin/next", import.meta.url),
);

function run(command, args, cwd) {
  execFileSync(command, args, {
    cwd,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
}

function hasCommand(command) {
  try {
    execFileSync(command, ["--version"], {
      stdio: "ignore",
      shell: process.platform === "win32",
    });
    return true;
  } catch {
    return false;
  }
}

if (!process.env.TURBO_HASH || !existsSync(exported)) {
  if (!existsSync(nextBin)) {
    const [command, prefix] = hasCommand("pnpm")
      ? ["pnpm", []]
      : ["corepack", ["pnpm"]];
    run(
      command,
      [
        ...prefix,
        "install",
        "--frozen-lockfile",
        "--filter",
        "@calibra-facil/docs",
      ],
      repoRoot,
    );
  }
  run(process.execPath, ["scripts/build.mjs"], docsDir);
}

rmSync(target, { recursive: true, force: true });
cpSync(exported, target, { recursive: true });
console.log("Copied the documentation into dist/docs.");
