import type { TimestampConfig } from "@calibra-facil/signing";

export interface TsaEnv {
  SIGNING_TSA_URL?: string;
  SIGNING_TSA_AUTH?: string;
  SIGNING_TSA_ICP_CONFORMANT?: string;
  SIGNING_TSA_TIMEOUT_MS?: string;
}

const MAX_TSA_TIMEOUT_MS = 60_000;

export function resolveTsaConfig(env: TsaEnv): TimestampConfig | null {
  const tsaUrl = env.SIGNING_TSA_URL?.trim();
  if (!tsaUrl) return null;

  const auth = env.SIGNING_TSA_AUTH?.trim();
  const timeoutMs = Number(env.SIGNING_TSA_TIMEOUT_MS?.trim());

  return {
    tsaUrl,
    ...(auth ? { headers: { Authorization: auth } } : {}),
    ...(Number.isInteger(timeoutMs) && timeoutMs > 0
      ? { timeoutMs: Math.min(timeoutMs, MAX_TSA_TIMEOUT_MS) }
      : {}),
    icpBrasilConformant: env.SIGNING_TSA_ICP_CONFORMANT?.trim() === "true",
    reason: "Carimbo do tempo - Certificado de Calibracao",
    location: "Brasil",
  };
}
