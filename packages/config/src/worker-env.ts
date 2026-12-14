export type WorkerSigningEnv = {
  SIGNING_MASTER_KEY?: string;
  SIGNING_MASTER_KEY_ID?: string;
  SIGNING_MASTER_KEY_PREVIOUS?: string;
  SIGNING_TSA_URL?: string;
  SIGNING_TSA_AUTH?: string;
  SIGNING_TSA_ICP_CONFORMANT?: string;
  SIGNING_TSA_TIMEOUT_MS?: string;
};

type SigningSettings = {
  readonly masterKey: string | undefined;
  readonly masterKeyId: string | undefined;
  readonly masterKeyPrevious: string | undefined;
  readonly tsaUrl: string | undefined;
  readonly tsaAuth: string | undefined;
  readonly tsaIcpConformant: boolean;
  readonly tsaTimeoutMs: number | undefined;
};

export function workerSigningEnv(signing: SigningSettings): WorkerSigningEnv {
  return {
    SIGNING_MASTER_KEY: signing.masterKey,
    SIGNING_MASTER_KEY_ID: signing.masterKeyId,
    SIGNING_MASTER_KEY_PREVIOUS: signing.masterKeyPrevious,
    SIGNING_TSA_URL: signing.tsaUrl,
    SIGNING_TSA_AUTH: signing.tsaAuth,
    SIGNING_TSA_ICP_CONFORMANT: signing.tsaIcpConformant ? "true" : "false",
    SIGNING_TSA_TIMEOUT_MS:
      signing.tsaTimeoutMs === undefined
        ? undefined
        : String(signing.tsaTimeoutMs),
  };
}
