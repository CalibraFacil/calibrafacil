import { execFile } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const packageRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const repoRoot = dirname(dirname(packageRoot));
const oxlintBin = join(repoRoot, "node_modules", ".bin", "oxlint");
const pluginPath = join(packageRoot, "src", "index.ts");

export type LintOutcome = {
  exitCode: number;
  output: string;
};

export async function lintFixtures(
  ruleName: string,
  files: Record<string, string>,
): Promise<LintOutcome> {
  const fixtureDir = await mkdtemp(join(tmpdir(), "calibra-oxlint-"));
  try {
    await writeFile(
      join(fixtureDir, ".oxlintrc.json"),
      JSON.stringify({
        jsPlugins: [pluginPath],
        categories: { correctness: "off" },
        rules: {
          [`calibra/${ruleName}`]: "error",
        },
      }),
    );

    for (const [relPath, source] of Object.entries(files)) {
      const filePath = join(fixtureDir, relPath);
      await mkdir(dirname(filePath), { recursive: true });
      await writeFile(filePath, source);
    }

    try {
      const { stdout, stderr } = await execFileAsync(
        oxlintBin,
        ["--config", ".oxlintrc.json", "."],
        { cwd: fixtureDir },
      );
      return { exitCode: 0, output: `${stdout}${stderr}` };
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        "code" in error &&
        typeof error.code === "number" &&
        "stdout" in error &&
        "stderr" in error
      ) {
        return {
          exitCode: error.code,
          output: `${String(error.stdout)}${String(error.stderr)}`,
        };
      }
      throw error;
    }
  } finally {
    await rm(fixtureDir, { recursive: true, force: true });
  }
}

export async function lintRepoPaths(
  ruleName: string,
  paths: string[],
): Promise<LintOutcome> {
  const configDir = await mkdtemp(join(tmpdir(), "calibra-oxlint-cfg-"));
  try {
    const configPath = join(configDir, ".oxlintrc.json");
    await writeFile(
      configPath,
      JSON.stringify({
        jsPlugins: [pluginPath],
        categories: { correctness: "off" },
        rules: { [`calibra/${ruleName}`]: "error" },
      }),
    );
    try {
      const { stdout, stderr } = await execFileAsync(
        oxlintBin,
        ["--config", configPath, ...paths],
        { cwd: repoRoot, maxBuffer: 64 * 1024 * 1024 },
      );
      return { exitCode: 0, output: `${stdout}${stderr}` };
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        "code" in error &&
        typeof error.code === "number" &&
        "stdout" in error &&
        "stderr" in error
      ) {
        return {
          exitCode: error.code,
          output: `${String(error.stdout)}${String(error.stderr)}`,
        };
      }
      throw error;
    }
  } finally {
    await rm(configDir, { recursive: true, force: true });
  }
}

export async function expectClean(
  ruleName: string,
  files: Record<string, string>,
): Promise<void> {
  const { exitCode, output } = await lintFixtures(ruleName, files);
  if (exitCode !== 0 || output.includes(`calibra(${ruleName})`)) {
    throw new Error(
      `expected calibra/${ruleName} to pass but oxlint reported:\n${output}`,
    );
  }
}

export async function expectViolation(
  ruleName: string,
  files: Record<string, string>,
): Promise<string> {
  const { exitCode, output } = await lintFixtures(ruleName, files);
  if (exitCode === 0 || !output.includes(`calibra(${ruleName})`)) {
    throw new Error(
      `expected calibra/${ruleName} to report a violation but oxlint passed:\n${output}`,
    );
  }
  return output;
}
