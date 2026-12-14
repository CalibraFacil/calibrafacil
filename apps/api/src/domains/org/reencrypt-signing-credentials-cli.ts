import { parseArgs } from "node:util";
import { signingIssues } from "@calibra-facil/config";
import { signingKeyringFromEnv } from "@calibra-facil/signing";

import type { reencryptSigningCredentials } from "./reencrypt-signing-credentials";

const USAGE = `Usage: reencrypt-signing-credentials [--dry-run]`;

export type ReencryptCliDeps = {
  readSigning: () => {
    readonly masterKey: string | undefined;
    readonly masterKeyId: string | undefined;
    readonly masterKeyPrevious: string | undefined;
  };
  reencrypt: typeof reencryptSigningCredentials;
  log: (line: string) => void;
  error: (line: string) => void;
};

export async function runReencryptCli(
  argv: readonly string[],
  deps: ReencryptCliDeps,
): Promise<number> {
  const fail = (message: string): number => {
    deps.error(`${message}\n\n${USAGE}`);
    return 1;
  };

  let values;
  try {
    ({ values } = parseArgs({
      args: [...argv],
      options: {
        "dry-run": { type: "boolean", default: false },
        help: { type: "boolean", short: "h", default: false },
      },
    }));
  } catch {
    return fail("Unknown or malformed arguments.");
  }
  if (values.help) {
    deps.log(USAGE);
    return 0;
  }

  let signing;
  try {
    signing = deps.readSigning();
  } catch {
    return fail("The signing configuration could not be read.");
  }
  const issues = signingIssues(signing);
  if (issues.length > 0) {
    return fail(
      `The signing key ring is misconfigured:\n${issues
        .map((issue) => `  ${issue.variable}: ${issue.message}`)
        .join("\n")}`,
    );
  }
  let keyring;
  try {
    keyring = signingKeyringFromEnv({
      SIGNING_MASTER_KEY: signing.masterKey,
      SIGNING_MASTER_KEY_ID: signing.masterKeyId,
      SIGNING_MASTER_KEY_PREVIOUS: signing.masterKeyPrevious,
    });
  } catch (error) {
    return fail(
      `The signing key ring is misconfigured: ${error instanceof Error ? error.message : "unknown error"}`,
    );
  }
  if (!keyring) return fail("SIGNING_MASTER_KEY is not set.");

  const dryRun = values["dry-run"] === true;
  let summary;
  try {
    summary = await deps.reencrypt({ keyring, dryRun });
  } catch (error) {
    deps.error(
      `reencrypt-signing-credentials failed (${error instanceof Error ? error.name : "error"}); see the server and database logs.`,
    );
    return 1;
  }

  for (const row of summary.rows) {
    deps.log(
      `credential ${row.id} (org ${row.organizationId}, unit ${row.unitId}, serial ${row.serialNumber}): ${row.outcome} ${row.from} -> ${row.to}${row.error ? ` (${row.error})` : ""}`,
    );
  }
  deps.log(
    `${dryRun ? "[dry run] " : ""}current KEK ${summary.currentKekId}: ${summary.total} credential(s), ${dryRun ? "would re-encrypt" : "re-encrypted"} ${summary.rewrapped}, unchanged ${summary.unchanged}, skipped ${summary.skipped}, failed ${summary.failed}`,
  );
  return summary.failed > 0 ? 1 : 0;
}
