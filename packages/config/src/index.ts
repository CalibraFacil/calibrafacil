import { currentEnv, type EnvSource } from "./define";
import {
  apiRuntime,
  localServerRuntime,
  portalRuntime,
  webRuntime,
  workerRuntime,
} from "./runtimes";

export function loadApiConfig(env: EnvSource = currentEnv()) {
  return apiRuntime.load(env);
}

export function loadWorkerConfig(env: EnvSource = currentEnv()) {
  return workerRuntime.load(env);
}

export function loadLocalServerConfig(env: EnvSource = currentEnv()) {
  return localServerRuntime.load(env);
}

export function loadWebConfig(env: EnvSource) {
  return webRuntime.load(env);
}

export function loadPortalConfig(env: EnvSource) {
  return portalRuntime.load(env);
}

export type ApiConfig = ReturnType<typeof loadApiConfig>;

export { ConfigError, isProductionEnv, type EnvSource } from "./define";
export { parseEnvFile, type EnvFile } from "./env-file";
export type { PlatformEmailTransport } from "./groups/email";
export { DEFAULT_API_URL, DEFAULT_APP_URL } from "./origin-defaults";
export {
  readAuthConfig,
  readDatabaseConfig,
  readDesktopConfig,
  readEmailConfig,
  readInstrumentCatalogConfig,
  readJobsConfig,
  readNfseConfig,
  readObservabilityConfig,
  readOutboundConfig,
  readOriginsConfig,
  readRetentionConfig,
  readRuntimeConfig,
  readSigningConfig,
  signingIssues,
  readSyncConfig,
  readStorageConfig,
  readRenderingConfig,
} from "./runtimes";
export {
  localServerEnvNames,
  readLocalServerEnvironment,
  type LocalServerSettings,
} from "./groups/local-server";
export {
  LOCAL_SERVER_BOOTSTRAP_ENV,
  LOCAL_SERVER_BOOTSTRAP_STDIN_ENV,
  LOCAL_SERVER_DEFAULT_HOST,
  LOCAL_SERVER_DEFAULT_PORT,
  LOCAL_SERVER_DEFAULT_URL,
} from "./local-server-defaults";
export { rawEnv, setProcessEnv, setProcessEnvDefault } from "./process-env";
export { failFast, failFastAsync } from "./startup";
export { workerSigningEnv, type WorkerSigningEnv } from "./worker-env";
