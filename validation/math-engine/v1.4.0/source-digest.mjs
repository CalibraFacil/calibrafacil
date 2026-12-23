#!/usr/bin/env node
// The digest of the sources the engine's module is built from, and the commits
// that hold them. A commit's hash changes when a branch is rebased; the bytes
// of the files do not, so the dossier cites the engine's source by this digest.
//
//   node validation/math-engine/v1.4.0/source-digest.mjs           # of the working tree
//   node validation/math-engine/v1.4.0/source-digest.mjs --list    # and the listing it is the digest of
//   node validation/math-engine/v1.4.0/source-digest.mjs --find    # the commits of this repository with the manifest's digest
//
// The files, under packages/math-engine/rust: every .rs file and Cargo.toml of
// crates/, except those in a directory named `tests` or `probe` and those named
// `tests.rs` or `test_support.rs`; and the build's own Cargo.toml, Cargo.lock,
// rust-toolchain.toml, build-pins.json and .cargo/config.toml. The digest is
// the SHA-256 of the listing `sha256sum` writes of them in byte order of their
// paths, one line a file: the file's SHA-256, two spaces, its path from that
// directory.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repository = join(here, "..", "..", "..");
const SOURCE = "packages/math-engine/rust";
const BUILD_FILES = [".cargo/config.toml", "Cargo.lock", "Cargo.toml", "build-pins.json", "rust-toolchain.toml"];

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const byBytes = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b));

function isSource(path) {
  if (BUILD_FILES.includes(path)) return true;
  const parts = path.split("/");
  const name = parts.at(-1);
  if (parts[0] !== "crates" || parts.includes("tests") || parts.includes("probe")) return false;
  return name === "Cargo.toml" || (name.endsWith(".rs") && name !== "tests.rs" && name !== "test_support.rs");
}

function listingOf(files) {
  return files
    .filter(([path]) => isSource(path))
    .sort(([a], [b]) => byBytes(a, b))
    .map(([path, read]) => `${sha256(read())}  ${path}\n`)
    .join("");
}

function workingTree() {
  const root = join(repository, SOURCE);
  const files = readdirSync(join(root, "crates"), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(root.length + 1).replaceAll("\\", "/"));
  return listingOf([...files, ...BUILD_FILES].map((path) => [path, () => readFileSync(join(root, path))]));
}

const git = (...args) => execFileSync("git", ["-C", repository, ...args], { maxBuffer: 1 << 28 });

function commitListing(commit) {
  const tree = git("ls-tree", "-r", "-z", commit, "--", SOURCE).toString("utf8");
  const files = tree
    .split("\0")
    .filter((line) => line !== "")
    .map((line) => {
      const [meta, path] = line.split("\t");
      return [path.slice(SOURCE.length + 1), () => git("cat-file", "blob", meta.split(" ")[2])];
    });
  return listingOf(files);
}

function find(digest) {
  const commits = git("log", "--format=%H%x09%cs%x09%s", "HEAD", "--", `${SOURCE}/crates`, ...BUILD_FILES.map((path) => `${SOURCE}/${path}`))
    .toString("utf8")
    .split("\n")
    .filter((line) => line !== "");
  let found = false;
  for (const line of commits) {
    if (sha256(commitListing(line.split("\t")[0])) === digest) {
      found = true;
      console.log(line);
    } else if (found) {
      break;
    }
  }
  return found;
}

const argument = process.argv[2];
if (argument === "--find") {
  const manifest = JSON.parse(readFileSync(join(here, "manifest.json"), "utf8"));
  if (!find(manifest.source.sha256)) {
    console.error(`no commit reachable from HEAD holds the sources of digest ${manifest.source.sha256}`);
    process.exit(1);
  }
} else if (argument === undefined || argument === "--list") {
  const listing = workingTree();
  if (argument === "--list") process.stdout.write(listing);
  console.log(sha256(listing));
} else {
  console.error(`unknown argument ${argument}`);
  process.exit(2);
}
