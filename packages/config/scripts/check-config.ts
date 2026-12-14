import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  CHECKABLE_RUNTIMES,
  checkConfig,
  isCheckableRuntime,
} from "../src/check";
import { parseEnvFile } from "../src/env-file";

function usage(message: string): never {
  console.error(
    `${message}\nUsage: config:check --runtime ${CHECKABLE_RUNTIMES.join("|")} [--env-file <path>] [--production]`,
  );
  process.exit(2);
}

function option(args: readonly string[], name: string): string | undefined {
  const index = args.indexOf(name);
  if (index < 0) return undefined;
  const value = args[index + 1];
  if (value === undefined || value.startsWith("--")) {
    usage(`${name} needs a value`);
  }
  return value;
}

const args = process.argv.slice(2);
const runtime = option(args, "--runtime");
if (runtime === undefined) usage("--runtime is required");
if (!isCheckableRuntime(runtime)) usage(`unknown runtime "${runtime}"`);

const envFile = option(args, "--env-file");
let env: Record<string, string | undefined> = process.env;
if (envFile !== undefined) {
  const path = resolve(process.cwd(), envFile);
  let contents: string;
  try {
    contents = readFileSync(path, "utf8");
  } catch {
    usage(`cannot read ${envFile}`);
  }
  const parsed = parseEnvFile(contents);
  if (parsed.problems.length > 0) {
    console.error(
      `${envFile} has malformed lines:\n${parsed.problems.map((problem) => `  - ${problem}`).join("\n")}`,
    );
    process.exit(1);
  }
  env = parsed.env;
}

const result = checkConfig(runtime, env, {
  production: args.includes("--production"),
});

if (result.ok) {
  console.log(result.report);
} else {
  console.error(result.report);
  process.exit(1);
}
