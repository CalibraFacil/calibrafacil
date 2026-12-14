import { ConfigError, isProductionEnv, type EnvSource } from "./define";
import { parseEnvFile, type EnvFile } from "./env-file";
import {
  loadApiConfig,
  loadLocalServerConfig,
  loadWorkerConfig,
} from "./index";

export const CHECKABLE_RUNTIMES = ["api", "worker", "local-server"] as const;
export type CheckableRuntime = (typeof CHECKABLE_RUNTIMES)[number];

export function isCheckableRuntime(value: string): value is CheckableRuntime {
  return CHECKABLE_RUNTIMES.some((runtime) => runtime === value);
}

export interface CheckResult {
  readonly ok: boolean;
  readonly report: string;
}

export function checkConfig(
  runtime: CheckableRuntime,
  env: EnvSource,
  options: { production?: boolean } = {},
): CheckResult {
  const effective: EnvSource = options.production
    ? { ...env, NODE_ENV: "production" }
    : env;

  try {
    switch (runtime) {
      case "api":
        loadApiConfig(effective);
        break;
      case "worker":
        loadWorkerConfig(effective);
        break;
      case "local-server":
        loadLocalServerConfig(effective);
        break;
    }
  } catch (error) {
    if (error instanceof ConfigError) {
      return { ok: false, report: error.message };
    }
    throw error;
  }

  const production = isProductionEnv(effective);
  const mode = production
    ? "production requirements applied"
    : "NODE_ENV is not production: only types were checked; add --production to apply the production requirements";
  return { ok: true, report: `${runtime} configuration is valid (${mode})` };
}
